// The browser runtime: it parses the published agent network, runs its agents as
// JavaScript, dispatches agent, action and peer calls, and bounds the execution
// (spec §3.1). Two planners can drive the same graph:
//
//   * "llm"      — the visitor's own model picks each tool call.
//   * "scripted" — a deterministic planner follows the same published tool graph
//                  with no model calls, so the site works with no key at all.
//
// Whatever drives it, the graph, the schemas, the effects, the consent cards and
// the limits are the runtime's, not the model's.

import { NetworkError, resolveToolRef } from './network.js';
import { validateArgs } from './schema.js';
import { PeerLoader } from './peers.js';
import { LlmClient } from './llm.js';
import { parseBrief } from './brief.js';

export class Budgets {
  constructor(overrides = {}) {
    this.maxSteps = 80;
    this.maxDepth = 4;
    this.maxPeerCalls = 24;
    this.maxMs = 180000;
    this.maxToolCallsPerAgent = 12;
    Object.assign(this, overrides);
  }
}

/** The network's own max_steps applies, but never above the runtime's ceiling. */
export function budgetsFor(network, overrides = {}) {
  const declared = Number(network?.max_steps);
  const budgets = new Budgets(overrides);
  if (Number.isFinite(declared) && declared > 0 && overrides.maxSteps === undefined) {
    budgets.maxSteps = Math.min(declared, 120);
  }
  return budgets;
}

const shortJson = (value, n = 240) => {
  let text;
  try { text = JSON.stringify(value); } catch (err) { text = String(value); }
  if (text === undefined) text = String(value);
  return text.length > n ? `${text.slice(0, n - 1)}…` : text;
};

const roleOf = (agent) => {
  const refs = (agent.tools || []).map((r) => (typeof r === 'string' ? r : ''));
  if (refs.some((r) => r === 'website_get_project_state')) return 'analyst';
  if (refs.includes('website_rank_offers')) return 'comparator';
  if (refs.some((r) => r === 'website_record_offer')) return 'broker';
  return 'specialist';
};

const cap = (word) => String(word || '').charAt(0).toUpperCase() + String(word || '').slice(1);
const round2 = (n) => Math.round(n * 100) / 100;

export class Session {
  constructor({ manifest, entry, network, networkUrl, links, actions, ui, onEvent, mode = 'scripted', llm = null, budgets = {} }) {
    this.manifest = manifest;
    this.entry = entry;
    this.network = network;
    this.networkUrl = networkUrl;
    this.links = links || {};
    this.actions = actions;
    this.ui = ui;
    this.mode = mode;
    this.llm = llm;
    this.budgets = budgetsFor(network, budgets);
    this.onEvent = onEvent || (() => {});
    this.events = [];
    this.steps = 0;
    this.peerCalls = 0;
    this.startedAt = Date.now();
    this.origins = new Set();
    this.receipts = [];
    this.rememberedOrigins = new Set();
    this.loader = new PeerLoader({
      manifest,
      consent: async (info) => {
        if (this.rememberedOrigins.has(info.origin) || ui.rememberedOrigins?.has(info.origin)) {
          this.emit('consent', `Approval reused for ${info.origin}`, 'The visitor allowed this origin for the rest of the visit.');
          return true;
        }
        const answer = await ui.consent(info);
        const allow = typeof answer === 'object' ? Boolean(answer.allow) : Boolean(answer);
        const remember = typeof answer === 'object' ? Boolean(answer.rememberOrigin) : false;
        if (allow && remember) this.rememberedOrigins.add(info.origin);
        return allow;
      },
      onEvent: (e) => this.emit(e.kind, e.label, e.detail, e),
    });
  }

  emit(kind, label, detail = '', extra = {}) {
    const event = { at: Date.now(), kind, label, detail, ...extra };
    this.events.push(event);
    this.onEvent(event);
    return event;
  }

  charge(steps = 1) {
    this.steps += steps;
    if (this.steps > this.budgets.maxSteps) {
      throw new NetworkError('step_budget', `Execution stopped: this request went over its ${this.budgets.maxSteps}-step budget.`);
    }
    if (Date.now() - this.startedAt > this.budgets.maxMs) {
      throw new NetworkError('time_budget', 'Execution stopped: this request went over its time budget.');
    }
  }

  contextFor(kind, extra = {}) {
    return {
      kind,
      agentNames: new Set(this.network.tools.map((a) => a.name)),
      links: this.links,
      linkLabels: this.network.link_labels || this.manifest.link_labels || {},
      actionNames: Object.keys(this.actions),
      depth: 0,
      ...extra,
    };
  }

  agentNamed(ctx, name) {
    const agent = ctx.networkDoc?.tools?.find((a) => a.name === name)
      || this.network.tools.find((a) => a.name === name);
    if (!agent) throw new NetworkError('unknown_agent', `${name} is not an agent in this network`);
    return agent;
  }

  resolve(ctx, ref) {
    return resolveToolRef(ref, {
      agentNames: new Set((ctx.networkDoc || this.network).tools.map((a) => a.name)),
      links: ctx.links || {},
      linkLabels: ctx.linkLabels || {},
      actionNames: Object.keys(this.actions),
    });
  }

  // ---------------------------------------------------------------- entry point

  async runFrontAgent(request) {
    const front = this.entry.front_man;
    this.emit('router', this.mode === 'llm'
      ? `Model: ${this.llm?.model || 'unset'} via ${this.llm?.baseUrl || 'no router'}`
      : 'Simulation: deterministic planner, no model calls',
    this.mode === 'llm' ? 'The visitor\'s own key and router run the published graph.' : 'The same published graph, driven by rules instead of a model.');
    const ctx = this.contextFor('hub');
    const result = await this.runAgent(front, { request }, ctx);
    return result;
  }

  // --------------------------------------------------------------------- agents

  async runAgent(agentName, args, ctx) {
    this.charge();
    if (ctx.depth > this.budgets.maxDepth) {
      throw new NetworkError('depth_budget', `Execution stopped: composition went deeper than ${this.budgets.maxDepth} levels.`);
    }
    const agent = this.agentNamed(ctx, agentName);
    const check = validateArgs(agent.function?.parameters, args);
    if (!check.ok) {
      this.emit('error', `Refused ${agentName}: bad arguments`, check.errors.join('; '));
      throw new NetworkError('bad_arguments', `${agentName}: ${check.errors[0]}`);
    }
    this.emit('agent', `→ ${agentName}`, shortJson(args, 300), { agent: agentName });
    const result = this.mode === 'llm'
      ? await this.runAgentWithModel(agent, args, ctx)
      : await this.runAgentScripted(agent, args, ctx);
    const isFront = ctx.kind !== 'peer' && agentName === this.entry.front_man;
    if (result?.text && !isFront) this.emit('reply', `${agentName} answered`, result.text.slice(0, 400), { agent: agentName });
    return result;
  }

  async runAgentScripted(agent, args, ctx) {
    if (ctx.kind === 'peer') return this.scriptedVendorAgent(agent, args, ctx);
    if (agent.name === this.entry.front_man) return this.scriptedConcierge(agent, args, ctx);
    const role = roleOf(agent);
    if (role === 'analyst') return this.scriptedAnalyst(agent, args, ctx);
    if (role === 'broker') return this.scriptedBroker(agent, args, ctx);
    if (role === 'comparator') return this.scriptedComparator(agent, args, ctx);
    throw new NetworkError('unsupported_agent',
      `The simulation planner has no routine for ${agent.name}. Add a model key to run it with an LLM.`);
  }

  // ----------------------------------------------------------------- scripted: hub

  async scriptedConcierge(agent, args, ctx) {
    const request = String(args.request || '');
    if (!request.trim()) throw new NetworkError('empty_request', 'Type what you need a quote for first.');

    await this.callSiteAction('get_project_state', {}, ctx, agent);
    await this.runAgent(this.subAgent(ctx, 'analyst'), { request }, { ...ctx, depth: ctx.depth + 1 });
    const state = await this.callSiteAction('get_project_state', {}, ctx, agent);
    const brief = state.result?.brief || {};
    const services = (brief.services || []).filter((s) => ['move', 'clean', 'repair'].includes(s));
    if (!services.length) {
      return { text: 'I could not tell which service you need. Tell me whether it is a move, a clean or a repair — for example "movers and a cleaner for next Saturday".' };
    }

    // Every vendor prices one date. Ask the visitor for it instead of letting six
    // agents fail with "brief.date is required".
    const undated = services.filter((s) => !brief[`${s}_date`] && !brief.date);
    if (undated.length) {
      return {
        text: `I have the ${this.serviceList(services)} work, but not the day. Which date should the vendors quote — for example 2026-12-22, or "next Saturday"?`,
        brief,
        needs_date: undated,
      };
    }

    const brokerNames = this.brokerNames(ctx, services);
    this.emit('plan', `Fan-out to ${brokerNames.length} broker agent${brokerNames.length === 1 ? '' : 's'}`,
      brokerNames.map((b) => `${b} → ${this.peerLabelOf(ctx, b)}`).join('\n'));

    const rounds = await Promise.all(brokerNames.map((name) => this.runAgent(name, {
      brief: this.briefForService(brief, name.replace('_broker', '')),
    }, { ...ctx, depth: ctx.depth + 1 })));
    const misses = rounds.flatMap((r) => r?.misses || []);

    const counterEligible = Boolean(brief.cash_ready || brief.date_flexible);
    if (counterEligible) {
      this.emit('plan', 'Counter-offer round', `Cash: ${brief.cash_ready ? 'yes' : 'no'} · flexible date: ${brief.date_flexible ? 'yes' : 'no'}`);
      const counterRounds = await Promise.all(brokerNames.map((name) => this.runAgent(name, {
        brief: this.briefForService(brief, name.replace('_broker', '')),
        counter_offer: true,
        cash_ready: Boolean(brief.cash_ready),
        date_flexible: Boolean(brief.date_flexible),
        skip_if_closed: true,
      }, { ...ctx, depth: ctx.depth + 1 })));
      rounds.push(...counterRounds);
    }

    const ranked = await this.runAgent(this.subAgent(ctx, 'comparator'), { budget_total: brief.budget_total }, { ...ctx, depth: ctx.depth + 1 });
    const ranking = ranked.ranking || {};
    return { text: this.summaryText(brief, ranking, { misses, negotiated: counterEligible }), ranking, brief, rounds };
  }

  serviceList(services = []) {
    const names = services.map((s) => ({ move: 'moving', clean: 'cleaning', repair: 'repair' }[s] || s));
    if (names.length <= 1) return names.join('');
    return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  }

  subAgent(ctx, role) {
    const front = (ctx.kind === 'peer' ? ctx.peer.entry.front_man : this.entry.front_man);
    const found = (ctx.networkDoc || this.network).tools
      .find((a) => a.name !== front && roleOf(a) === role);
    if (!found) throw new NetworkError('missing_agent', `This network has no ${role} agent`);
    return found.name;
  }

  brokerNames(ctx, services) {
    const agents = (ctx.networkDoc || this.network).tools;
    const names = [];
    for (const service of services) {
      const byName = agents.find((a) => a.name === `${service}_broker`);
      const byPeer = agents.find((a) => roleOf(a) === 'broker'
        && (a.tools || []).some((ref) => {
          if (typeof ref !== 'string') return false;
          const label = (ctx.linkLabels?.[ref] || this.network.link_labels?.[ref] || '').toLowerCase();
          return label.includes(service === 'clean' ? 'clean' : service === 'move' ? 'mov' : 'hand');
        }));
      const chosen = byName || byPeer;
      if (chosen) names.push(chosen.name);
    }
    return [...new Set(names)];
  }

  peerLabelOf(ctx, brokerName) {
    const agent = this.agentNamed(ctx, brokerName);
    for (const ref of agent.tools || []) {
      try {
        const tool = this.resolve(ctx, ref);
        if (tool.kind === 'peer') return tool.label || tool.url;
      } catch (err) { /* ignore */ }
    }
    return 'no partner';
  }

  briefForService(brief, service) {
    const date = brief[`${service}_date`] || brief.date;
    const share = brief.budget_total && brief.services?.length
      ? Math.round(brief.budget_total / brief.services.length)
      : undefined;
    if (service === 'move') {
      return {
        date,
        bedrooms: brief.bedrooms ?? 1,
        stairs_flights: brief.stairs_flights ?? 0,
        packing: Boolean(brief.packing),
        notes: brief.notes || '',
        budget: share,
      };
    }
    if (service === 'clean') {
      return {
        date,
        bedrooms: brief.bedrooms ?? 1,
        deep_clean: brief.deep_clean !== false,
        notes: brief.notes || '',
        budget: share,
      };
    }
    return {
      date,
      tasks: brief.repair_tasks || [],
      notes: brief.notes || '',
      budget: share,
    };
  }

  async scriptedAnalyst(agent, args, ctx) {
    const state = await this.callSiteAction('get_project_state', {}, ctx, agent);
    const parsed = parseBrief(args.request, { today: new Date().toISOString().slice(0, 10) });
    // The request that is open owns the brief: nothing from an earlier request is
    // carried over (no stale floors, dates or payment terms).
    const previous = state.result?.brief || {};
    const brief = { ...parsed };
    if (!brief.notes && previous.notes) brief.notes = previous.notes;
    const size = brief.bedrooms === 0 ? 'studio'
      : (brief.bedrooms !== undefined && brief.bedrooms !== null ? `${brief.bedrooms} bed` : 'not stated');
    const stairs = brief.stairs_flights !== undefined && brief.stairs_flights !== null
      ? `${brief.stairs_flights} flights of stairs` : 'not stated';
    const payment = brief.cash_ready === true ? 'cash' : brief.cash_ready === false ? 'card' : 'not stated';
    const wrote = await this.callSiteAction('set_project_brief', brief, ctx, agent);
    const lines = [
      `Services: ${(brief.services || []).join(', ') || 'none detected'}`,
      `Date: ${brief.date || 'not stated'}`,
      `Size: ${size}`,
      `Stairs: ${stairs}`,
      `Budget: ${brief.budget_total ? `$${brief.budget_total}` : 'not stated'}`,
      `Payment: ${payment}`,
      `Dates: ${brief.date_flexible ? 'flexible' : 'not stated'}`,
      `Negotiation: ${brief.cash_ready || brief.date_flexible ? 'on' : 'off — cash or a flexible date unlocks a counter-offer'}`,
    ];
    return { text: lines.join(' · '), brief, ok: wrote.status === 'succeeded' };
  }

  async scriptedBroker(agent, args, ctx) {
    const tools = (agent.tools || []).map((ref) => this.resolve(ctx, ref));
    const partners = tools.filter((t) => t.kind === 'peer');
    if (!partners.length) throw new NetworkError('no_partner', `${agent.name} has no partner network to call`);
    const recordRef = tools.find((t) => t.kind === 'action' && t.name === 'record_offer');
    const skipClosedCounter = Boolean(args.counter_offer && args.skip_if_closed);

    const lines = [];
    const quotes = [];
    const misses = [];
    for (const peer of partners) {
      try {
        const quote = await this.invokePeer(peer, {
          brief: args.brief || {},
          counter_offer: Boolean(args.counter_offer),
          cash_ready: Boolean(args.cash_ready),
          date_flexible: Boolean(args.date_flexible),
        }, { ...ctx, depth: ctx.depth + 1 });
        quotes.push(quote);
        // A vendor that is closed that day does not get to improve its price in the
        // counter-offer round; its first quote stands and the table shows it as closed.
        const closedCounter = skipClosedCounter && quote?.availability?.status === 'closed';
        if (recordRef && quote?.ok && !closedCounter) {
          await this.callSiteAction('record_offer', { offer: quote, broker: agent.name }, ctx, agent);
        }
        lines.push(quote?.ok
          ? `${quote.vendor}: $${quote.total} (${quote.availability?.status || 'unknown'})${quote.counter_offer && !closedCounter ? ' after counter-offer' : ''}${closedCounter ? ' — closed, first quote kept' : ''}`
          : `${peer.label || peer.url}: no quote — ${quote?.reason || 'unavailable'}`);
        if (quote && quote.ok === false) {
          misses.push({ code: 'no_quote', reason: `${quote.vendor || peer.label || peer.url}: ${quote.reason || 'no quote'}`, peer: peer.label || peer.url });
        }
      } catch (err) {
        lines.push(`${peer.label || peer.url}: unreachable — ${err.message}`);
        misses.push({ code: err.code || 'unreachable', reason: err.message, peer: peer.label || peer.url });
        this.emit('error', `${agent.name}: ${peer.label || peer.url} unreachable`, err.message);
      }
    }
    return { text: lines.join(' · '), quote: quotes.find((q) => q?.ok), quotes, misses };
  }

  async scriptedComparator(agent, args, ctx) {
    const ranked = await this.callSiteAction('rank_offers', args, ctx, agent);
    return { text: ranked.result?.summary || 'No offers to compare yet.', ranking: ranked.result };
  }

  async scriptedVendorAgent(agent, args, ctx) {
    const peer = ctx.peer;
    const bridge = this.loader.bridgeFor(peer);
    this.charge();
    await bridge.connect();
    this.originContacted(peer.origin, peer.base);

    const brief = args.brief || {};
    const card = await bridge.call('read_rate_card');
    this.emit('tool', `website_read_rate_card`, `${peer.name}: ${card.vendor} rate card, updated ${card.updated}`, { peer: peer.name });
    const date = brief.date;
    const avail = date ? await bridge.call('check_availability', { date }) : null;
    if (avail) {
      this.emit('tool', `website_check_availability`, `${peer.name}: ${date} → ${avail.status}${avail.next_available ? `, next ${avail.next_available}` : ''}`, { peer: peer.name });
    }
    const quote = await bridge.call('quote_service', {
      brief,
      counter_offer: Boolean(args.counter_offer),
      cash_ready: Boolean(args.cash_ready),
      date_flexible: Boolean(args.date_flexible),
    });
    this.emit('tool', `website_quote_service`, `${peer.name}: ${quote.ok ? `$${quote.total} on ${quote.availability?.date}` : quote.reason}`, { peer: peer.name });
    const text = quote.ok
      ? `${quote.vendor} quotes $${quote.total} for ${quote.availability?.date} (${quote.availability?.status}).`
      : `${quote.vendor} cannot quote: ${quote.reason}`;
    return { text, quote };
  }

  summaryText(brief, ranking, { misses = [], negotiated = true } = {}) {
    const best = ranking?.best_by_service || {};
    const entries = Object.entries(best);
    if (!entries.length) {
      if (misses.length && misses.every((m) => m?.code === 'consent_declined')) {
        return 'You did not allow any vendor contact, so there is no quote to compare. Run the request again and choose “Allow this contact” — or tick the box in that dialog to allow the remaining vendor sites for this visit in one go.';
      }
      const reasons = [...new Set(misses.map((m) => m?.reason).filter(Boolean))].slice(0, 2);
      return `No vendor agent came back with a quote${reasons.length ? ` (${reasons.join('; ')})` : ''}. Check that the vendor contact is allowed and that the date is ahead of you, then run it again.`;
    }
    const parts = entries.map(([service, entry]) => `${cap(service)}: ${entry.vendor} $${entry.total}`);
    const first = ranking?.first_quotes_total && ranking.first_quotes_total !== ranking.recommended_total
      ? ` Before negotiation the cheapest came to $${ranking.first_quotes_total}.` : '';
    const budgetLine = ranking?.budget
      ? ` Recommended total $${ranking.recommended_total} against a $${ranking.budget} budget`
        + (ranking.recommended_total > ranking.budget
          ? ` — $${round2(ranking.recommended_total - ranking.budget)} over, so it is the best available rather than one that fits.`
          : `, $${round2(ranking.budget - ranking.recommended_total)} to spare.`)
      : ` Recommended total $${ranking?.recommended_total ?? 0}.`;
    const noNegotiation = !negotiated
      ? ' I did not run a counter-offer round: tell me you can pay cash or that your date is flexible and I will push on price.' : '';
    return `Here is what the vendor agents came back with — ${parts.join(' · ')}.${first}${budgetLine}${noNegotiation}`;
  }

  // -------------------------------------------------------------------- LLM path

  async runAgentWithModel(agent, args, ctx) {
    if (!this.llm?.apiKey) {
      throw new NetworkError('no_key', 'No model key is set. Add one under AI model settings, or switch to the simulation.');
    }
    const client = new LlmClient(this.llm);
    const { schemas, byName } = this.toolSchemas(agent, ctx);
    const system = [
      agent.instructions || `You are ${agent.name}.`,
      ctx.kind === 'peer'
        ? 'You are a partner site agent running inside another site\'s browser runtime. The caller sees your answer as a tool result.'
        : 'You run in the visitor\'s browser on the Harbourline Home Desk.',
      'Call a tool for every fact and every action. Never invent a price, a date or a status.',
      this.network.commondefs?.replacement_strings?.grounding_rules || '',
    ].join('\n');
    const messages = [
      { role: 'system', content: system },
      { role: 'user', content: `Task input as JSON:\n${JSON.stringify(args, null, 2)}` },
    ];
    let toolCalls = 0;
    for (let i = 0; i < 10; i += 1) {
      this.charge();
      const reply = await client.chat({ messages, tools: schemas });
      if (!reply.toolCalls.length) {
        return { text: reply.content || '(the model returned no text)' };
      }
      messages.push({ role: 'assistant', content: reply.content || '', tool_calls: reply.toolCalls });
      for (const call of reply.toolCalls) {
        toolCalls += 1;
        if (toolCalls > this.budgets.maxToolCallsPerAgent) {
          throw new NetworkError('tool_budget', `${agent.name} tried more than ${this.budgets.maxToolCallsPerAgent} tool calls.`);
        }
        const name = call.function?.name;
        let parsedArgs = {};
        try { parsedArgs = call.function?.arguments ? JSON.parse(call.function.arguments) : {}; } catch (err) {
          messages.push({ role: 'tool', tool_call_id: call.id, name, content: JSON.stringify({ status: 'failed', message: 'arguments were not valid JSON' }) });
          continue;
        }
        const tool = byName.get(name);
        if (!tool) {
          messages.push({ role: 'tool', tool_call_id: call.id, name, content: JSON.stringify({ status: 'failed', message: `no tool named ${name}` }) });
          continue;
        }
        let out;
        try {
          out = await this.invokeTool(tool.tool, parsedArgs, ctx);
        } catch (err) {
          out = { status: 'failed', code: err.code || 'error', message: err.message };
        }
        messages.push({ role: 'tool', tool_call_id: call.id, name, content: JSON.stringify(out).slice(0, 8000) });
      }
    }
    throw new NetworkError('step_budget', `${agent.name} kept calling tools without answering.`);
  }

  toolSchemas(agent, ctx) {
    const schemas = [];
    const byName = new Map();
    let peerIndex = 0;
    for (const ref of agent.tools || []) {
      let tool;
      try { tool = this.resolve(ctx, ref); } catch (err) { continue; }
      if (tool.kind === 'action') {
        const action = this.actions[tool.name];
        const name = `website_${tool.name}`;
        schemas.push({
          type: 'function',
          function: {
            name,
            description: `${action?.effect === 'irreversible' ? '[irreversible] ' : action?.effect === 'write' ? '[write] ' : '[read] '}${action?.description || tool.name}`,
            parameters: action?.parameters || { type: 'object', properties: {} },
          },
        });
        byName.set(name, { tool, kind: 'action' });
      } else if (tool.kind === 'agent') {
        const target = this.agentNamed(ctx, tool.name);
        schemas.push({
          type: 'function',
          function: { name: `agent_${tool.name}`, description: target.function.description, parameters: target.function.parameters },
        });
        byName.set(`agent_${tool.name}`, { tool, kind: 'agent' });
      } else if (tool.kind === 'peer') {
        const name = `partner_${(tool.name || `peer${peerIndex}`).replace(/[^a-z0-9_]/gi, '_')}`;
        peerIndex += 1;
        schemas.push({
          type: 'function',
          function: {
            name,
            description: `Ask ${tool.label || tool.name}, another agent website, for a quote. Its agent runs in this browser on the visitor's model and key.`,
            parameters: {
              type: 'object',
              properties: {
                brief: { type: 'object', description: 'The structured brief: date, bedrooms, stairs_flights, packing, deep_clean, tasks, notes, budget.' },
                counter_offer: { type: 'boolean', description: 'True to ask for a better price.' },
                cash_ready: { type: 'boolean' },
                date_flexible: { type: 'boolean' },
              },
              required: ['brief'],
            },
          },
        });
        byName.set(name, { tool, kind: 'peer' });
      } else if (tool.kind === 'mcp') {
        const name = `mcp_${peerIndex++}`;
        schemas.push({
          type: 'function',
          function: { name, description: `MCP server ${tool.url}`, parameters: { type: 'object', properties: { tool: { type: 'string' }, args: { type: 'object' } }, required: ['tool'] } },
        });
        byName.set(name, { tool, kind: 'mcp' });
      }
    }
    return { schemas, byName };
  }

  async invokeTool(tool, args, ctx) {
    if (tool.kind === 'action') return this.callSiteAction(tool.name, args, ctx, null);
    if (tool.kind === 'agent') return this.runAgent(tool.name, args, { ...ctx, depth: ctx.depth + 1 });
    if (tool.kind === 'peer') {
      const quote = await this.invokePeer(tool, args, { ...ctx, depth: ctx.depth + 1 });
      return { status: 'succeeded', vendor: quote?.vendor, quote, availability: quote?.availability };
    }
    if (tool.kind === 'mcp') {
      throw new NetworkError('mcp_unsupported', 'This static runtime does not load third-party MCP servers; the minimum profile does not require it.');
    }
    throw new NetworkError('bad_tool', 'unknown tool kind');
  }

  // ----------------------------------------------------------------------- peers

  async invokePeer(tool, args, ctx) {
    this.charge();
    this.peerCalls += 1;
    if (this.peerCalls > this.budgets.maxPeerCalls) {
      throw new NetworkError('peer_budget', `Execution stopped: more than ${this.budgets.maxPeerCalls} partner calls.`);
    }
    const peer = await this.loader.load(tool.url, {
      label: tool.label,
      purpose: `ask ${tool.label || tool.name} for a quote`,
      preview: shortJson(args.brief || args, 140),
    });
    this.originContacted(peer.origin, peer.base);
    const peerCtx = {
      ...ctx,
      kind: 'peer',
      peer,
      networkDoc: peer.network,
      links: {},
      linkLabels: peer.network.link_labels || {},
      depth: ctx.depth + 1,
    };
    const front = peer.entry.front_man;
    const result = await this.runAgent(front, args, peerCtx);
    this.emit('peer', `${peer.name} answered`, (result?.text || '').slice(0, 300), { peer: peer.name });
    return result?.quote || result;
  }

  originContacted(origin, base) {
    if (this.origins.has(base)) return;
    this.origins.add(base);
    this.emit('origin', `Contacted ${origin}`, base);
  }

  // ----------------------------------------------------------------- site actions

  async callSiteAction(name, args, ctx, agent) {
    const action = this.actions[name];
    if (!action) throw new NetworkError('unknown_action', `no site action named ${name}`);
    const check = validateArgs(action.parameters, args);
    if (!check.ok) {
      this.emit('error', `Refused website_${name}`, check.errors.join('; '));
      throw new NetworkError('bad_arguments', `website_${name}: ${check.errors[0]}`);
    }
    const effect = action.effect || 'read';
    this.emit('action', `website_${name} (${effect})`, shortJson(args, 220), { action: name, effect });
    if (effect === 'irreversible') {
      const agreed = await this.ui.confirm({
        action: name,
        effect,
        args,
        destination: 'This page',
        description: action.description,
      });
      if (!agreed) {
        this.emit('action', `website_${name} cancelled`, 'The visitor declined. Nothing changed.');
        return { status: 'cancelled' };
      }
    }
    let result;
    try {
      result = await action.handler(args, ctx);
    } catch (err) {
      this.emit('error', `website_${name} has an unknown outcome`, err.message);
      return { status: 'unknown', message: `The call may or may not have happened: ${err.message}. It was not retried.` };
    }
    const receipt = { action: name, effect, at: Date.now(), ok: !(result && result.ok === false) };
    this.receipts.push(receipt);
    if (result && result.ok === false) {
      this.emit('action', `website_${name} refused`, result.reason || 'the page refused the call');
    }
    return { status: 'succeeded', result };
  }

  close() {
    this.loader.close();
  }
}
