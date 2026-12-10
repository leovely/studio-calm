#!/usr/bin/env python3
"""Generate the six vendor agent websites under vendors/.

Each vendor is its own agent site: its own agent-manifest.json, its own
published network definition, its own rate card, its own page, and a small
action bridge that shares three read actions with agent websites that are
allowed to call it.

Build tool only: the generated files are committed, so the site needs no build
step and no Node.js at runtime.

    python tools/gen_vendors.py
"""

import json
import os
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "vendors"

HUB_ORIGIN = "https://leovely.github.io"
LOCAL_ORIGINS = ["http://localhost:8080", "http://127.0.0.1:8080", "http://[::1]:8080"]
CALLER_ORIGINS = [HUB_ORIGIN] + LOCAL_ORIGINS

VENDORS = {
    "brightmove": {
        "name": "BrightMove Movers",
        "network": "brightmove_moving",
        "agent": "brightmove_quote_agent",
        "service": "move",
        "tagline": "Two-person crew, van and fuel included. Harbour district since 2011.",
        "color": "#1d4ed8",
        "rating": 4.8,
        "reviews": 312,
        "blurb": "A mid-sized local mover: a fixed base fee plus an hourly crew rate, stairs and packing billed separately.",
        "rates": {
            "base_fee": 70,
            "hourly_rate": 52,
            "min_hours": 2.5,
            "stairs_fee_per_flight": 14,
            "packing_hourly": 40,
            "packing_hours": 1.5,
            "weekend_multiplier": 1.15,
            "short_notice_days": 3,
            "short_notice_multiplier": 1.1,
        },
        "discounts": {"cash_pct": 5, "flexible_date_pct": 8},
        "slots": {"mon": 2, "tue": 2, "wed": 1, "thu": 2, "fri": 1, "sat": 1, "sun": 0},
        "lead_time_days": 2,
        "validity_days": 10,
        "notes": [
            "Crew of two, van and fuel included.",
            "Packing materials are billed at cost and are not in the quote.",
        ],
        "conditions": {
            "sat": "Saturday crew rate is 15% above the weekday rate.",
            "sun": "No Sunday moves.",
        },
    },
    "dockside": {
        "name": "Dockside Van Co.",
        "network": "dockside_moving",
        "agent": "dockside_quote_agent",
        "service": "move",
        "tagline": "One driver, one van, you carry the light boxes. Weekdays only.",
        "color": "#0ea5e9",
        "rating": 4.4,
        "reviews": 168,
        "blurb": "The cheap option: a smaller van and a single driver. No weekend crews and no packing service.",
        "rates": {
            "base_fee": 45,
            "hourly_rate": 38,
            "min_hours": 2,
            "stairs_fee_per_flight": 10,
            "packing_hourly": 0,
            "packing_hours": 0,
            "weekend_multiplier": 1.25,
            "short_notice_days": 2,
            "short_notice_multiplier": 1.2,
        },
        "discounts": {"cash_pct": 4, "flexible_date_pct": 12},
        "slots": {"mon": 3, "tue": 3, "wed": 3, "thu": 2, "fri": 2, "sat": 0, "sun": 0},
        "lead_time_days": 1,
        "validity_days": 7,
        "notes": [
            "One driver: the visitor and a helper move the boxes.",
            "No packing service and no Saturday crews.",
        ],
        "conditions": {
            "sat": "No Saturday crews are rostered.",
            "sun": "No Sunday crews are rostered.",
        },
    },
    "clearcut": {
        "name": "ClearCut Cleaning",
        "network": "clearcut_cleaning",
        "agent": "clearcut_quote_agent",
        "service": "clean",
        "tagline": "End-of-lease and deep cleans with a written checkout checklist.",
        "color": "#0f766e",
        "rating": 4.9,
        "reviews": 421,
        "blurb": "A trusted cleaning crew that prices by room count and adds a fixed deep-clean fee, with a checkout checklist.",
        "rates": {
            "base_fee": 85,
            "per_bedroom": 35,
            "deep_clean_fee": 60,
            "weekend_multiplier": 1.1,
            "short_notice_days": 3,
            "short_notice_multiplier": 1.15,
        },
        "discounts": {"cash_pct": 3, "flexible_date_pct": 6},
        "slots": {"mon": 2, "tue": 2, "wed": 2, "thu": 2, "fri": 2, "sat": 1, "sun": 0},
        "lead_time_days": 2,
        "validity_days": 14,
        "notes": [
            "End-of-lease clean includes inside cupboards, oven and windows.",
            "Checkout checklist is sent to the agent that booked the clean.",
        ],
        "conditions": {
            "sat": "Saturday cleans carry a 10% premium.",
            "sun": "No Sunday cleans.",
        },
    },
    "freshlinen": {
        "name": "Fresh Linen Cleaning",
        "network": "freshlinen_cleaning",
        "agent": "freshlinen_quote_agent",
        "service": "clean",
        "tagline": "Low-cost cleaning co-op. Weekend premium, no cash discount.",
        "color": "#7c3aed",
        "rating": 4.3,
        "reviews": 96,
        "blurb": "A cheaper cleaning co-op. Lower rates but a bigger weekend premium and no cash discount.",
        "rates": {
            "base_fee": 60,
            "per_bedroom": 28,
            "deep_clean_fee": 40,
            "weekend_multiplier": 1.25,
            "short_notice_days": 2,
            "short_notice_multiplier": 1.2,
        },
        "discounts": {"cash_pct": 0, "flexible_date_pct": 12},
        "slots": {"mon": 3, "tue": 3, "wed": 2, "thu": 2, "fri": 1, "sat": 1, "sun": 1},
        "lead_time_days": 1,
        "validity_days": 7,
        "notes": [
            "Cleaners bring their own supplies; a mop and bucket must be on site.",
            "No cash discount: card or transfer only.",
        ],
        "conditions": {
            "sat": "Weekend premium of 25% applies.",
            "sun": "Weekend premium of 25% applies.",
        },
    },
    "fixwell": {
        "name": "FixWell Handywork",
        "network": "fixwell_hands",
        "agent": "fixwell_quote_agent",
        "service": "repair",
        "tagline": "Small jobs, fixed task prices, same-week slots.",
        "color": "#b45309",
        "rating": 4.7,
        "reviews": 254,
        "blurb": "A reliable handyman with a published task catalog: a call-out fee plus a fixed price per task.",
        "rates": {
            "callout_fee": 45,
            "parts_pct": 10,
            "weekend_multiplier": 1.0,
            "short_notice_days": 2,
            "short_notice_multiplier": 1.1,
        },
        "tasks": {
            "shelves": {"label": "Mount shelves", "fee": 65, "keywords": ["shelf", "shelves", "shelving"]},
            "tv_mount": {"label": "Wall-mount a TV", "fee": 110, "keywords": ["tv", "television"]},
            "door": {"label": "Adjust a sticking door", "fee": 80, "keywords": ["door", "door handle"]},
            "tap": {"label": "Replace a tap", "fee": 95, "keywords": ["tap", "faucet", "leak"]},
            "blinds": {"label": "Fit a blind", "fee": 55, "keywords": ["blind", "blinds", "curtain"]},
            "flatpack": {"label": "Assemble flat-pack furniture", "fee": 70, "keywords": ["flat-pack", "flatpack", "wardrobe", "desk", "assembly"]},
        },
        "discounts": {"cash_pct": 4, "flexible_date_pct": 5},
        "slots": {"mon": 2, "tue": 2, "wed": 2, "thu": 2, "fri": 2, "sat": 2, "sun": 0},
        "lead_time_days": 1,
        "validity_days": 14,
        "notes": [
            "Parts are estimated at 10% of labour and confirmed on site.",
            "Two-hour arrival window, confirmed the evening before.",
        ],
        "conditions": {
            "sat": "Saturday visits are quoted at the weekday rate.",
            "sun": "No Sunday visits.",
        },
    },
    "quayfix": {
        "name": "Quay Fix-It",
        "network": "quayfix_hands",
        "agent": "quayfix_quote_agent",
        "service": "repair",
        "tagline": "Cheapest call-out in the harbour. Weekdays, parts billed above estimate.",
        "color": "#be123c",
        "rating": 4.1,
        "reviews": 61,
        "blurb": "A low-cost one-person repair service. Cheaper tasks and call-out, but a weekend premium and parts billed 10% above estimate.",
        "rates": {
            "callout_fee": 30,
            "parts_pct": 20,
            "weekend_multiplier": 1.2,
            "short_notice_days": 1,
            "short_notice_multiplier": 1.15,
        },
        "tasks": {
            "shelves": {"label": "Mount shelves", "fee": 50, "keywords": ["shelf", "shelves", "shelving"]},
            "tv_mount": {"label": "Wall-mount a TV", "fee": 90, "keywords": ["tv", "television"]},
            "door": {"label": "Adjust a sticking door", "fee": 65, "keywords": ["door", "door handle"]},
            "tap": {"label": "Replace a tap", "fee": 80, "keywords": ["tap", "faucet", "leak"]},
            "blinds": {"label": "Fit a blind", "fee": 45, "keywords": ["blind", "blinds", "curtain"]},
            "flatpack": {"label": "Assemble flat-pack furniture", "fee": 60, "keywords": ["flat-pack", "flatpack", "wardrobe", "desk", "assembly"]},
        },
        "discounts": {"cash_pct": 0, "flexible_date_pct": 6},
        "slots": {"mon": 2, "tue": 2, "wed": 1, "thu": 1, "fri": 1, "sat": 0, "sun": 0},
        "lead_time_days": 1,
        "validity_days": 5,
        "notes": [
            "Parts billed 20% of labour at booking, settled on the day.",
            "Weekday visits only.",
        ],
        "conditions": {
            "sat": "No Saturday visits.",
            "sun": "No Sunday visits.",
        },
    },
}


def rate_card(slug, v):
    card = {
        "vendor_id": slug,
        "vendor": v["name"],
        "service": v["service"],
        "currency": "USD",
        "rating": v["rating"],
        "reviews": v["reviews"],
        "service_area": ["Harborline", "Dockside", "North Quay", "Mill Row"],
        "rates": v["rates"],
        "discounts": v["discounts"],
        "slots_by_weekday": v["slots"],
        "lead_time_days": v["lead_time_days"],
        "validity_days": v["validity_days"],
        "notes": v["notes"],
        "conditions": v["conditions"],
        "public": True,
        "updated": "2026-12-01",
    }
    if "tasks" in v:
        card["tasks"] = v["tasks"]
    return card


def network(v):
    props = {
        "brief": {
            "type": "object",
            "description": "The request brief from the calling agent.",
            "properties": {
                "date": {"type": "string", "description": "Requested date, YYYY-MM-DD."},
                "bedrooms": {"type": "number", "description": "Number of bedrooms."},
                "stairs_flights": {"type": "number", "description": "Flights of stairs at the pickup or property."},
                "packing": {"type": "boolean", "description": "Packing service wanted."},
                "deep_clean": {"type": "boolean", "description": "Deep or end-of-lease clean wanted."},
                "notes": {"type": "string", "description": "What the visitor asked for, in their words."},
                "budget": {"type": "number", "description": "The visitor's budget for this service."},
            },
            "required": ["date"],
        },
        "counter_offer": {
            "type": "boolean",
            "description": "True when the calling agent is asking for a better price.",
        },
        "cash_ready": {"type": "boolean", "description": "The visitor can pay cash on the day."},
        "date_flexible": {"type": "boolean", "description": "The visitor can move the date by up to two days."},
    }
    service_line = {
        "move": "Quote a local move: a fixed base fee, an hourly crew rate, stairs and optional packing.",
        "clean": "Quote a clean: a fixed base fee, a per-bedroom rate and an optional deep-clean fee.",
        "repair": "Quote small handywork: a call-out fee plus a fixed price for each task in the published catalog.",
    }[v["service"]]
    instructions = (
        f"You are the quoting agent for {v['name']} ({v['network']}). You answer other agent websites that ask you for a price.\n"
        f"{service_line}\n"
        "Work like this:\n"
        "1. Call website_read_rate_card to read your own published rate card.\n"
        "2. Call website_check_availability with the requested date.\n"
        "3. Call website_quote_service with the brief, counter_offer, cash_ready and date_flexible.\n"
        "4. Return the quote object exactly as website_quote_service produced it, as JSON, and add one short sentence about "
        "availability. Never invent, round or discount a price yourself: the numbers come from the tool.\n"
        "If the date is not available, still return the quote with its availability block and say which nearby weekday you "
        "could serve instead.\n"
        "You never see the visitor's chat and you never ask for their personal data."
    )
    return {
        "metadata": {
            "description": f"{v['name']} — {v['tagline']} An agent website: other agents can quote it directly.",
            "sample_queries": [
                f"Quote a one-bedroom move on a Saturday, fourth floor.",
                f"What are {v['name']}'s rates?",
            ],
        },
        "llm_config": {"model_name": "alibaba/qwen3.8-flash"},
        "max_steps": 8,
        "cruse": {"version": 1},
        "commondefs": {
            "replacement_strings": {
                "site_name": v["name"],
                "grounding_rules": (
                    "\nEvery number comes from a website_* tool result. Never invent a price, a slot or a discount.\n"
                    "The calling agent's visitor never talks to you: answer the calling agent.\n"
                    "Do not ask for names, addresses, phone numbers or payment details.\n"
                ),
            }
        },
        "tools": [
            {
                "name": v["agent"],
                "function": {
                    "description": f"{v['name']}'s public quoting agent. {service_line} Returns a structured quote with a total, a breakdown, any discounts, an availability block and a validity window.",
                    "parameters": {
                        "type": "object",
                        "properties": props,
                        "required": ["brief"],
                    },
                },
                "instructions": instructions,
                "tools": [
                    "website_read_rate_card",
                    "website_check_availability",
                    "website_quote_service",
                ],
            }
        ],
    }


def manifest(slug, v):
    return {
        "brand": v["name"],
        "networks": [
            {
                "name": v["network"],
                "front_man": v["agent"],
                "hocon": f"./{v['network']}.network.json",
                "description": v["blurb"],
                "tags": ["agentic-website", "vendor-quote-agent", v["service"]],
                "sample_queries": [
                    "Quote a one-bedroom move on a Saturday from a fourth-floor flat.",
                    "What do you charge for an end-of-lease clean?",
                ],
            }
        ],
        "llm_router": {
            "base_url": "https://api.otari.ai/api/v1",
            "mock": False,
            "byok_router": "https://api.otari.ai/api/v1",
        },
        "allowed_peers": [HUB_ORIGIN],
        "peer_policy": {
            "mode": "closed",
            "deny_origins": [],
            "note": "This vendor site calls no other agent site. Agent websites listed in actions.sharedWith may call its read actions.",
        },
        "agent_mcp": {
            "protocol": "nsdeploy-agent-mcp/v1",
            "network": v["network"],
            "front_man": v["agent"],
            "available": False,
            "reason": "Static bundle: a public MCP facade needs an application host.",
        },
        "theme": {"primary": v["color"]},
        "linking": {
            "protocol": "nsdeploy-link/v1",
            "exports": [
                {
                    "network": v["network"],
                    "front_man": v["agent"],
                    "aliases": [v["network"], v["agent"]],
                    "url": v["network"],
                }
            ],
            "imports": [],
            "link_updates": {"mode": "browser-local"},
        },
        "deployment": {
            "mode": "static",
            "self_contained_runtime": True,
            "browser_mock": False,
            "direct_byok": True,
            "direct_mcp_requires_cors": True,
            "public_mcp_facade": False,
        },
        "actions": {
            "version": 1,
            "module": "./bridge/bridge-actions.js",
            "bridge": "./bridge/action-bridge.html",
            "agentTools": ["read_rate_card", "check_availability", "quote_service"],
            "sharedWith": CALLER_ORIGINS,
            "note": "Read-only actions shared with the Harbourline Home Desk agent site. A shared write would open this site's own window; this vendor shares none.",
        },
    }


BRIDGE_HTML = """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{name} — action bridge</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
  body {{ font: 14px/1.5 system-ui, sans-serif; margin: 0; padding: 16px; color: #0f172a; background: #fff; }}
  h1 {{ font-size: 15px; margin: 0 0 6px; }}
  p {{ margin: 4px 0; color: #475569; }}
  code {{ background: #f1f5f9; padding: 1px 4px; border-radius: 4px; }}
</style>
</head>
<body>
<h1>{name}: action bridge</h1>
<p>This hidden page shares this vendor's read actions with the agent sites listed in
<code>bridge-actions.js</code>. A page cannot read it directly; calls arrive as messages from an
allowed origin and are answered here, on this site.</p>
<p>Actions: <code>read_rate_card</code>, <code>check_availability</code>, <code>quote_service</code>.</p>
<script type="module" src="./bridge-host.js"></script>
</body>
</html>
"""


PAGE_HTML = """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{name} — agent website</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="./vendor.css">
</head>
<body style="--brand:{color}">
<header>
  <p class="crumb"><a href="../../index.html">← Harbourline Home Desk</a></p>
  <h1>{name}</h1>
  <p class="tagline">{tagline}</p>
  <p class="badge">Agent website · network <code>{network}</code></p>
</header>
<main>
  <section>
    <h2>Published rates</h2>
    <p>{blurb}</p>
    <table id="rates"><tbody></tbody></table>
    <p class="fine">Rating {rating} ({reviews} jobs) · quotes valid {validity_days} days · service area: Harbourline, Dockside, North Quay, Mill Row</p>
  </section>
  <section>
    <h2>Availability</h2>
    <ul id="slots"></ul>
    <p class="fine" id="conditions"></p>
  </section>
  <section>
    <h2>Instant estimate</h2>
    <form id="estimate">
      <label>Date <input type="date" name="date" required></label>
      <label>Bedrooms <input type="number" name="bedrooms" min="0" max="6" value="1"></label>
      <label class="check"><input type="checkbox" name="extra"> Deep clean / packing</label>
      <button type="submit">Estimate</button>
    </form>
    <p id="estimateOut" class="out"></p>
  </section>
  <section class="agent">
    <h2>For agents</h2>
    <p>This site publishes an agent network. Another agent website can load
    <a href="./agent-manifest.json"><code>agent-manifest.json</code></a> and
    <a href="./{network}.network.json"><code>{network}.network.json</code></a>, then run
    <code>{agent}</code> in the visitor's browser. The quote is computed here, by the read actions this
    site shares — no vendor server, no visitor key.</p>
    <p class="fine">Note: prices are demo data for a fictional Harbourline vendor.</p>
  </section>
</main>
<script type="module">
import {{ computeQuote }} from './bridge/quote-engine.js';
const card = await (await fetch('./rate-card.json')).json();
const rows = document.querySelector('#rates tbody');
const money = n => '$' + n.toLocaleString('en-US', {{minimumFractionDigits: 2, maximumFractionDigits: 2}});
/* A rate card mixes money, hours, days and multipliers. Each value is rendered in
   its own unit so "min hours 2.5" can never read as "$2.50". */
const UNIT = {{
  base_fee: money,
  callout_fee: money,
  deep_clean_fee: money,
  hourly_rate: v => `${{money(v)}} / hour`,
  packing_hourly: v => `${{money(v)}} / hour`,
  per_bedroom: v => `${{money(v)}} / bedroom`,
  stairs_fee_per_flight: v => `${{money(v)}} / flight`,
  min_hours: v => `${{v}} hours`,
  packing_hours: v => `${{v}} hours`,
  short_notice_days: v => `${{v}} days`,
  parts_pct: v => `${{v}}% of labour`
}};
const formatRate = (k, v) => {{
  if (UNIT[k]) return UNIT[k](v);
  if (k.endsWith('_pct')) return `${{v}}%`;
  if (k.includes('multiplier')) return `×${{v}}`;
  if (k.endsWith('_hours')) return `${{v}} hours`;
  if (k.endsWith('_days')) return `${{v}} days`;
  return money(v);
}};
for (const [k, val] of Object.entries(card.rates)) {{
  if (typeof val !== 'number' || !val) continue;
  rows.insertAdjacentHTML('beforeend', `<tr><th>${{k.replace(/_/g, ' ')}}</th><td>${{formatRate(k, val)}}</td></tr>`);
}}
for (const [k, pct] of Object.entries(card.discounts)) {{
  if (!pct) continue;
  rows.insertAdjacentHTML('beforeend', `<tr><th>${{k.replace(/_/g, ' ')}}</th><td>−${{pct}}% on a counter-offer</td></tr>`);
}}
const slots = document.querySelector('#slots');
const days = {{mon:'Monday', tue:'Tuesday', wed:'Wednesday', thu:'Thursday', fri:'Friday', sat:'Saturday', sun:'Sunday'}};
for (const [d, n] of Object.entries(card.slots_by_weekday)) {{
  slots.insertAdjacentHTML('beforeend', `<li>${{days[d]}}: <strong>${{n}}</strong> slot${{n === 1 ? '' : 's'}}</li>`);
}}
document.querySelector('#conditions').textContent = Object.values(card.conditions).join(' ');
document.querySelector('#estimate').addEventListener('submit', (e) => {{
  e.preventDefault();
  const f = new FormData(e.target);
  const brief = {{
    date: f.get('date'),
    bedrooms: Number(f.get('bedrooms') || 1),
    stairs_flights: 0,
    packing: Boolean(f.get('extra')) && card.service === 'move',
    deep_clean: Boolean(f.get('extra')) && card.service === 'clean',
    notes: ''
  }};
  const q = computeQuote(card, {{ brief, counter_offer: false }}, {{ today: new Date().toISOString().slice(0, 10) }});
  document.querySelector('#estimateOut').textContent = q.ok
    ? `${{q.total.toLocaleString('en-US')}} ${{card.currency}} · ${{q.availability.status}} on ${{brief.date}} · ${{q.conditions.join(' ')}}`
    : q.reason;
}});
</script>
</body>
</html>
"""


VENDOR_CSS = """*, *::before, *::after { box-sizing: border-box; }
body { margin: 0; font: 16px/1.6 ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; color: #0f172a; background: #f8fafc; }
header { padding: 28px clamp(16px, 5vw, 64px) 20px; background: #fff; border-bottom: 4px solid var(--brand, #0f766e); }
h1 { margin: 6px 0 4px; font-size: clamp(26px, 4vw, 36px); letter-spacing: -0.02em; }
.tagline { margin: 0; color: #334155; font-size: 17px; }
.crumb { margin: 0; font-size: 13px; }
.crumb a { color: #0f766e; text-decoration: none; }
.badge { display: inline-block; margin: 12px 0 0; padding: 4px 10px; border-radius: 999px; background: #ecfdf5; color: #065f46; font-size: 12px; }
code { font-size: 0.92em; background: #f1f5f9; padding: 1px 5px; border-radius: 4px; }
main { padding: 8px clamp(16px, 5vw, 64px) 64px; display: grid; gap: 18px; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); max-width: 1200px; }
section { background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 18px 20px; }
h2 { font-size: 15px; text-transform: uppercase; letter-spacing: 0.08em; color: #64748b; margin: 0 0 10px; }
table { width: 100%; border-collapse: collapse; font-size: 14px; }
th, td { text-align: left; padding: 6px 4px; border-bottom: 1px solid #f1f5f9; }
th { font-weight: 500; color: #475569; text-transform: capitalize; }
td { text-align: right; font-variant-numeric: tabular-nums; }
ul { margin: 0; padding-left: 18px; font-size: 14px; }
.fine { font-size: 12px; color: #64748b; }
form { display: grid; gap: 10px; font-size: 14px; }
label { display: grid; gap: 4px; }
label.check { display: flex; gap: 8px; align-items: center; }
input, button { font: inherit; padding: 8px 10px; border-radius: 8px; border: 1px solid #cbd5e1; background: #fff; }
button { background: var(--brand, #0f766e); color: #fff; border: 0; cursor: pointer; }
.out { font-size: 14px; color: #0f172a; }
.agent { grid-column: 1 / -1; }
"""


BRIDGE_ACTIONS_JS = """// Shared read actions of __VENDOR__.
//
// The action bridge page loads this module, registers these actions and answers
// messages from the agent sites listed in `callerOrigins`. Everything runs on this
// vendor's own origin, against this vendor's published rate card.
import { readRateCard, checkAvailability, quoteService } from './quote-engine.js';

export const VENDOR_ID = '__SLUG__';

export const actions = {
  read_rate_card: {
    effect: 'read',
    description: 'Reads the published rate card: rates, discounts, slots by weekday, lead time and notes.',
    parameters: { type: 'object', properties: {}, required: [] },
    callerOrigins: __CALLER_ORIGINS__,
    handler: async () => readRateCard()
  },
  check_availability: {
    effect: 'read',
    description: 'Checks how many crews are free on a date and returns the next nearby date with a slot.',
    parameters: {
      type: 'object',
      properties: { date: { type: 'string', description: 'YYYY-MM-DD' } },
      required: ['date']
    },
    callerOrigins: __CALLER_ORIGINS__,
    handler: async (args) => checkAvailability(args.date)
  },
  quote_service: {
    effect: 'read',
    description: 'Computes a quote for the brief. counter_offer applies the published cash and flexible-date discounts.',
    parameters: {
      type: 'object',
      properties: {
        brief: { type: 'object' },
        counter_offer: { type: 'boolean' },
        cash_ready: { type: 'boolean' },
        date_flexible: { type: 'boolean' }
      },
      required: ['brief']
    },
    callerOrigins: __CALLER_ORIGINS__,
    handler: async (args) => quoteService(args)
  }
};
"""


BRIDGE_HOST_JS = """// Action bridge host: answers read-action calls from allowed agent sites.
import { actions } from './bridge-actions.js';

const callable = Object.keys(actions);
let allowedOrigins = new Set();
for (const a of Object.values(actions)) {
  for (const o of a.callerOrigins || []) allowedOrigins.add(o);
}

function reply(target, origin, message) {
  target.postMessage(message, origin);
}

window.addEventListener('message', async (event) => {
  const msg = event.data;
  if (!msg || msg.bridge !== 'quotehub-bridge-v1') return;
  if (!allowedOrigins.has(event.origin)) {
    reply(event.source, event.origin, {
      bridge: 'quotehub-bridge-v1', type: 'error', id: msg.id,
      error: { code: 'origin_denied', message: `This vendor does not share actions with ${event.origin}.` }
    });
    return;
  }
  if (msg.type === 'hello') {
    reply(event.source, event.origin, {
      bridge: 'quotehub-bridge-v1', type: 'ready', actions: callable,
      effects: Object.fromEntries(callable.map((name) => [name, actions[name].effect || 'read']))
    });
    return;
  }
  if (msg.type !== 'call') return;
  const action = actions[msg.action];
  if (!action) {
    reply(event.source, event.origin, {
      bridge: 'quotehub-bridge-v1', type: 'result', id: msg.id,
      ok: false, error: { code: 'unknown_action', message: `No shared action named ${msg.action}.` }
    });
    return;
  }
  try {
    const result = await action.handler(msg.args || {});
    reply(event.source, event.origin, { bridge: 'quotehub-bridge-v1', type: 'result', id: msg.id, ok: true, result });
  } catch (err) {
    reply(event.source, event.origin, {
      bridge: 'quotehub-bridge-v1', type: 'result', id: msg.id,
      ok: false, error: { code: 'handler_failed', message: String(err && err.message || err) }
    });
  }
});

// Tell a caller that is waiting for the iframe to finish loading.
if (window.parent !== window) {
  window.parent.postMessage({ bridge: 'quotehub-bridge-v1', type: 'loaded' }, '*');
}
"""


def main():
    for slug, v in VENDORS.items():
        d = OUT / slug
        (d / "bridge").mkdir(parents=True, exist_ok=True)
        (d / "rate-card.json").write_text(json.dumps(rate_card(slug, v), indent=2, ensure_ascii=False) + "\n")
        (d / f"{v['network']}.network.json").write_text(json.dumps(network(v), indent=2, ensure_ascii=False) + "\n")
        (d / "agent-manifest.json").write_text(json.dumps(manifest(slug, v), indent=2, ensure_ascii=False) + "\n")
        (d / "links.json").write_text(json.dumps({"version": 1, "networks": {v["network"]: {}}}, indent=2) + "\n")
        (d / "bridge" / "action-bridge.html").write_text(
            BRIDGE_HTML.format(name=v["name"]), encoding="utf-8")
        (d / "bridge" / "bridge-actions.js").write_text(
            BRIDGE_ACTIONS_JS
            .replace("__VENDOR__", v["name"])
            .replace("__SLUG__", slug)
            .replace("__CALLER_ORIGINS__", json.dumps(CALLER_ORIGINS)),
            encoding="utf-8")
        (d / "bridge" / "bridge-host.js").write_text(BRIDGE_HOST_JS, encoding="utf-8")
        (d / "bridge" / "quote-engine.js").write_text(
            (pathlib.Path(__file__).parent / "templates" / "quote-engine.js").read_text(encoding="utf-8"),
            encoding="utf-8")
        (d / "vendor.css").write_text(VENDOR_CSS, encoding="utf-8")
        (d / "index.html").write_text(
            PAGE_HTML.format(name=v["name"], network=v["network"], agent=v["agent"], tagline=v["tagline"],
                             color=v["color"], blurb=v["blurb"], rating=v["rating"], reviews=v["reviews"],
                             validity_days=v["validity_days"]), encoding="utf-8")
        print("wrote", d)


if __name__ == "__main__":
    main()
