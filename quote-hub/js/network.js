// Network and manifest handling: parse, validate and resolve the published
// Neuro SAN data model as the MVP profile describes it (spec §2, §3.2, §3.3).

export class NetworkError extends Error {
  constructor(code, message, detail) {
    super(message);
    this.name = 'NetworkError';
    this.code = code;
    this.detail = detail;
  }
}

const isUrl = (v) => typeof v === 'string' && /^https?:\/\//i.test(v);

export function stripTrailingSlash(url) {
  return String(url).replace(/\/+$/, '');
}

export function validateNetwork(doc) {
  const errors = [];
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) {
    return { ok: false, errors: ['the network definition is not a JSON object'] };
  }
  const agents = doc.tools;
  if (!Array.isArray(agents) || agents.length === 0) {
    return { ok: false, errors: ['network.tools must be a non-empty array of agents'] };
  }
  const names = new Set();
  for (const [i, agent] of agents.entries()) {
    const at = `tools[${i}]`;
    if (!agent || typeof agent !== 'object') { errors.push(`${at} is not an object`); continue; }
    if (typeof agent.name !== 'string' || !agent.name.trim()) {
      errors.push(`${at}.name is required`);
      continue;
    }
    if (names.has(agent.name)) errors.push(`duplicate agent name: ${agent.name}`);
    names.add(agent.name);
    const fn = agent.function;
    if (!fn || typeof fn !== 'object') errors.push(`${agent.name}.function is required`);
    else {
      if (typeof fn.description !== 'string' || !fn.description.trim()) errors.push(`${agent.name}.function.description is required`);
      const p = fn.parameters;
      if (!p || p.type !== 'object' || typeof p.properties !== 'object') {
        errors.push(`${agent.name}.function.parameters must be an object JSON Schema`);
      }
    }
    if (agent.tools !== undefined && !Array.isArray(agent.tools)) {
      errors.push(`${agent.name}.tools must be an array`);
    }
    if (Array.isArray(agent.tools)) {
      for (const ref of agent.tools) {
        if (typeof ref === 'string' && ref.trim()) continue;
        if (ref && typeof ref === 'object' && isUrl(ref.url)) continue;
        errors.push(`${agent.name}.tools has an entry that is neither a name nor an MCP descriptor`);
      }
    }
  }
  if (Object.keys(names).length === 0 && !errors.length) errors.push('the network declares no agents');
  return { ok: errors.length === 0, errors, names };
}

export function validateManifest(doc) {
  const errors = [];
  if (!doc || typeof doc !== 'object') return { ok: false, errors: ['the manifest is not a JSON object'] };
  if (!Array.isArray(doc.networks) || doc.networks.length === 0) {
    return { ok: false, errors: ['manifest.networks must be a non-empty array'] };
  }
  const names = new Set();
  for (const [i, net] of doc.networks.entries()) {
    const at = `networks[${i}]`;
    if (!net || typeof net !== 'object') { errors.push(`${at} is not an object`); continue; }
    if (typeof net.name !== 'string' || !net.name) errors.push(`${at}.name is required`);
    else if (names.has(net.name)) errors.push(`duplicate network name: ${net.name}`);
    else names.add(net.name);
    if (typeof net.front_man !== 'string' || !net.front_man) errors.push(`${at}.front_man is required`);
    if (typeof net.hocon !== 'string' || !net.hocon) errors.push(`${at}.hocon is required`);
  }
  if (doc.allowed_peers !== undefined && !Array.isArray(doc.allowed_peers)) {
    errors.push('manifest.allowed_peers must be an array of origins');
  }
  return { ok: errors.length === 0, errors, names };
}

/** Checks that the front agent exists and every internal reference resolves. */
export function checkReferences(network, frontMan, links = {}) {
  const errors = [];
  const warnings = [];
  const names = new Set(network.tools.map((a) => a.name));
  if (!names.has(frontMan)) errors.push(`front_man ${frontMan} is not an agent in this network`);
  for (const agent of network.tools) {
    for (const ref of agent.tools || []) {
      if (typeof ref !== 'string') continue;
      if (ref.startsWith('website_')) continue;
      if (names.has(ref)) continue;
      if (isUrl(ref)) continue;
      if (links[ref]) continue;
      errors.push(`${agent.name} references "${ref}", which is neither a local agent, a site action, a network URL nor a links.json binding`);
    }
  }
  if (!Object.keys(links).length) warnings.push('no links.json entry loaded; symbolic peer references must resolve at call time');
  return { ok: errors.length === 0, errors, warnings };
}

/**
 * Resolves one entry of an agent's tools list.
 * Returns {kind:'agent'|'action'|'peer'|'mcp', name, url?, label?}.
 */
export function resolveToolRef(ref, ctx) {
  const { agentNames, links = {}, linkLabels = {}, actionNames = [] } = ctx;
  if (ref && typeof ref === 'object') {
    if (!isUrl(ref.url)) throw new NetworkError('bad_tool', 'MCP descriptor has no url');
    return { kind: 'mcp', name: ref.url, url: ref.url, tools: ref.tools || [] };
  }
  const value = String(ref);
  if (value.startsWith('website_')) {
    const action = value.slice('website_'.length);
    if (actionNames.length && !actionNames.includes(action)) {
      throw new NetworkError('unknown_action', `site action ${action} is not registered on this page`);
    }
    return { kind: 'action', name: action };
  }
  if (agentNames.has(value)) return { kind: 'agent', name: value };
  if (isUrl(value)) return { kind: 'peer', name: value, url: value, label: linkLabels[value] || value };
  if (links[value]) return { kind: 'peer', name: value, url: links[value], label: linkLabels[value] || value };
  throw new NetworkError('unresolved_tool', `cannot resolve tool reference "${value}"`);
}

export async function fetchJson(url) {
  const res = await fetch(url, { headers: { accept: 'application/json' }, mode: 'cors', credentials: 'omit' });
  if (!res.ok) throw new NetworkError('fetch_failed', `${url} returned HTTP ${res.status}`);
  const text = await res.text();
  try { return JSON.parse(text); } catch (err) {
    throw new NetworkError('bad_json', `${url} is not valid JSON`);
  }
}

export function originAllowed(origin, manifest) {
  const policy = manifest?.peer_policy || {};
  if ((policy.deny_origins || []).includes(origin)) return { allowed: false, reason: `${origin} is on this site's deny list` };
  const allowed = manifest?.allowed_peers || [];
  if (policy.mode === 'open') return { allowed: true, reason: 'open peer policy' };
  if (allowed.includes(origin)) return { allowed: true, reason: 'listed in allowed_peers' };
  return { allowed: false, reason: `${origin} is not in allowed_peers` };
}
