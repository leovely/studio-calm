# Harbourline Home Desk

An **open agentic website** where your own concierge agent negotiates with independent home-service
vendor agents **in your browser** and hands back a ranked quote comparison.

Moving, an end-of-lease clean, two shelves that need mounting: today that is six phone calls, six
"someone will call you back", and no way to compare. Here one personal agent briefs three specialist
brokers, six vendor agents quote their own published rates, the concierge pushes back once on price
with the flexibility you allow, and everything lands in one table with a recommendation.

- **Live site:** <https://leovely.github.io/studio-calm/quote-hub/>
- **Conformance check (runs in your browser):** <https://leovely.github.io/studio-calm/quote-hub/spec-check.html>
- **Code:** this folder — `agentic-quote-hub/` is the project name; the demo currently runs from the `quote-hub/` folder of the `studio-calm` repository while its own public repository is being set up. To move it, run `python3 tools/set_base.py <new base URL>` and push.
- Built for the [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/) against
  [MVP Profile 0.3](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md).

No server, no build step, no npm, no vendor account, no analytics, no third-party scripts.

---

## What makes it agentic (and not a chatbot)

| Piece | Where |
| --- | --- |
| A published agent network as **data** | [`quote_concierge.network.json`](./quote_concierge.network.json) — 6 agents: `concierge`, `brief_analyst`, `move_broker`, `clean_broker`, `repair_broker`, `comparator` |
| A **site manifest** that points at it | [`agent-manifest.json`](./agent-manifest.json) |
| A **browser runtime** that runs the graph | [`js/engine.js`](./js/engine.js), [`js/network.js`](./js/network.js) |
| **Site actions** the agents call | [`site-actions.js`](./site-actions.js) — read / write / irreversible, JSON Schema inputs |
| **Six other agent sites** it negotiates with | [`vendors/`](./vendors) — each with its own manifest, network, rate card and action bridge |
| **Peer links** by symbolic name | [`links.json`](./links.json) |
| **BYOK** model settings | [`js/settings.js`](./js/settings.js), ⚙ AI model settings on the page |
| Evidence it conforms | [`spec-check.html`](./spec-check.html) — 20+ checks, end-to-end, in your browser |

### The cast

```
concierge  (front agent, acts for the visitor)
├── brief_analyst        structures the request: services, date, bedrooms, stairs, budget, flexibility
├── move_broker    ──►   brightmove_moving   (BrightMove Movers)     ↗ its own agent site
│                  ──►   dockside_moving     (Dockside Van Co.)      ↗ its own agent site
├── clean_broker   ──►   clearcut_cleaning   (ClearCut Cleaning)     ↗ its own agent site
│                  ──►   freshlinen_cleaning (Fresh Linen Cleaning)  ↗ its own agent site
├── repair_broker  ──►   fixwell_hands       (FixWell Handywork)     ↗ its own agent site
│                  ──►   quayfix_hands       (Quay Fix-It)           ↗ its own agent site
└── comparator           ranks the offers, recommends one per service
```

Each vendor is a **separate agent website** at its own site base — `vendors/brightmove/`,
`vendors/clearcut/`, … — with its own `agent-manifest.json`, its own published `.network.json`, its own
public `rate-card.json`, and its own action bridge. The desk does not read the vendors' pages: it loads
each vendor's published agent network and runs it locally, after you agree to the contact.

## How a request runs

1. **Brief.** `brief_analyst` turns your sentence into a structured brief and calls
   `website_set_project_brief`.
2. **Fan out.** The concierge asks each broker that the brief needs. Each broker calls its partner
   network by name (`brightmove`, `clearcut`, …) — the runtime resolves the name through `links.json`,
   checks the origin against `allowed_peers`, shows you a consent card, then loads the vendor's
   manifest → network → and runs **that site's agent** in your browser.
3. **Authority stays with the vendor.** The vendor agent calls its own shared read actions
   (`read_rate_card`, `check_availability`, `quote_service`) through a hidden bridge on its own origin.
   That is where the price is computed — from the vendor's published rate card, not from the model's
   imagination.
4. **Counter-offer.** If you said you can pay cash or move the date, the concierge asks each available
   vendor agent for a better price once. Vendors apply **their own** published discounts; the desk
   cannot invent one.
5. **Compare.** `comparator` calls `website_rank_offers`, which scores each offer on price, whether the
   vendor can actually serve your date, and its rating. The table shows first quotes next to
   counter-offers and lists the vendors that cannot serve your date with the day they can.
6. **Hold.** Reserving is an `irreversible` site action: the runtime — not the model — shows you the
   destination and the arguments and waits for your confirmation before it writes a hold code.

## Two ways to run the same graph

- **Simulation (default, no key).** A deterministic planner follows the *same* published tool graph:
  it reads each agent's `tools` array and runs the routine that graph implies. Same agents, same
  actions, same consent cards, same budgets, zero model calls. This is why the site works for anyone
  who opens it.
- **Your own model (BYOK).** In ⚙ AI model settings pick Otari, OpenRouter, OpenAI or any
  OpenAI-compatible router, enter a model and your key. The runtime then hands each agent's published
  instructions and JSON-Schema tool definitions to your model and executes the calls it asks for.
  The key lives in this origin's `localStorage`, is sent only as an `Authorization` header to the
  router you chose, and never enters a URL, a prompt, a tool argument, a peer request or the activity
  log. "Remove key" deletes it.

## Spec conformance map (MVP Profile 0.3)

| Requirement | Evidence |
| --- | --- |
| §2 Common multi-agent representation | `quote_concierge.network.json` and every `vendors/*/*.network.json`: `metadata`, `tools[]` with `name`, `function.description`, `function.parameters` (JSON Schema), `instructions`, `tools[]`; `max_steps`; `commondefs.replacement_strings`; `link_labels` |
| §2.2 Data-only profile, no build-time includes | Hand-written resolved JSON; nothing depends on env vars or local paths |
| §3.1 Parse and validate before any model call | `js/network.js` (`validateNetwork`, `validateManifest`, `checkReferences`), called at boot and before every peer load |
| §3.1 Run the agent loop (tool calls, delegation, bounded history) | `js/engine.js` (`runAgent`, `runAgentWithModel`, `runAgentScripted`) |
| §3.1 Local site actions with schema, effect, confirmation | `site-actions.js`, `Session.callSiteAction` |
| §3.1 Report outcomes accurately; no retry of an unknown write | `callSiteAction` marks a thrown handler `unknown` and returns it without retrying |
| §3.1 Bound execution | `Budgets`: the network's `max_steps` (80 here) capped at 120, depth 4, 24 peer calls, 180 s, 12 tool calls per agent; failures are visible |
| §3.2 Peer protocol: URL = site base + network name, exact manifest match, fail closed | `js/peers.js` (`splitPeerUrl`, `PeerLoader.load`) |
| §3.2 Consent before third-party contact, per origin | `PeerLoader` + consent dialog (origin, purpose, request preview) |
| §3.2 Peer runs locally on the caller's router | `Session.invokePeer` runs the peer's front agent in the same session |
| §3.2 Cross-site actions stay on the owning origin | `vendors/*/bridge/*`: postMessage bridge, caller-origin allow list, read-only actions |
| §3.3 Minimum public files | `agent-manifest.json`, `*.network.json`, `links.json`, `rate-card.json` per vendor |
| §3.4 Cross-origin retrieval | Static hosting with CORS; peer fetches use `mode: 'cors'`, no credentials |
| §4 Pluggable inference, router-only disclosure, key handling | `js/llm.js`, `js/settings.js`; a peer never receives the key and cannot set the router |
| §5 Private context deny-by-default | No `sly_data` is passed to peers at all; only the plain request arguments cross the boundary |
| §5 Observable execution | Activity panel: router, agents, tool calls, actions, consents, contacted origins, errors |
| §6 Interoperability checks | `spec-check.html` runs them live (see below) |

**What this site does not do** (and says so): no MCP server, no coded-tool bundles, no cross-origin
*write* (vendors share reads only — a shared write would open the vendor's own window), no
authentication, no payments, no background work after the tab closes, and the LLM path needs your own
key. The vendors and prices are demo data.

## The `spec-check` page

Open `/spec-check.html`. It reads this site's live files, then each vendor site's, and runs the whole
network end to end with **no key**, printing PASS/FAIL per check:

manifest and network validation · front agent and reference resolution · links.json bindings ·
each vendor's manifest/network/rate card/bridge · a full 6-quote negotiation with counter-offers and a
ranking · step-budget accounting · contacted origins · *unknown network name fails closed* · *origin
outside `allowed_peers` is refused* · *over-budget request stops* · *invalid network rejected* ·
*declining the irreversible action writes nothing, confirming records a receipt*.

## Run it locally

Any static file server works (the site needs no Node at runtime):

```shell
python3 -m http.server 8080
# http://localhost:8080/
```

The vendor bridges allow `http://localhost:8080` and `http://127.0.0.1:8080` in their `callerOrigins`.
If you serve on another port, edit `tools/gen_vendors.py` (`LOCAL_ORIGINS`) and re-run it.

### Editing a vendor

Vendor sites are generated from one data table so their six rate cards stay consistent:

```shell
python3 tools/gen_vendors.py
```

Each vendor's quote maths lives in `vendors/*/bridge/quote-engine.js` (one shared copy). Prices are in
`vendors/<slug>/rate-card.json` — change a number, reload, and both the vendor's own page and the
agent quote change.

## Repository layout

```
agent-manifest.json              the desk's published agent manifest
quote_concierge.network.json     the desk's agent network (6 agents, data only)
links.json                       symbolic peer names → vendor network URLs
site-actions.js                  get/set brief, record offer, rank, reserve (read/write/irreversible)
index.html · styles.css          the desk page
js/
  app.js                         boot, wiring, settings, reserve flow
  engine.js                      the runtime: agent loops, budgets, actions, peers, consent
  network.js                     parse/validate/resolve the published data model
  peers.js                       peer URL → manifest → network → local execution
  bridge.js                      cross-origin action bridge client
  brief.js                       rule-based brief extractor (simulation)
  llm.js                         OpenAI-compatible BYOK client
  settings.js                    per-origin model profile storage
  state.js                       the page's own data (brief, offers, ranking, holds)
  ui.js                          transcript, comparison table, dialogs, activity
  spec-check.js                  the conformance harness
spec-check.html                  the page that runs it
vendors/<slug>/                  six vendor agent sites (manifest, network, rate card, bridge, page)
tools/gen_vendors.py             generator for the vendor sites
tools/templates/quote-engine.js  the shared vendor quote maths
```

## Licence

MIT — see [LICENSE](./LICENSE). The agent-network model follows the
[Neuro SAN HOCON reference](https://github.com/cognizant-ai-lab/neuro-san/blob/main/docs/agent_hocon_reference.md)
and the [Worldwide Agentic Web MVP spec](https://github.com/cognizant-ai-labs/agentic-web) by Cognizant
AI Lab; this repository is an independent implementation of that public profile and shares no code
with the reference runtime.
