// Rule-based brief extractor.
//
// This is the deterministic stand-in for the model when a visitor runs the site
// without a key: it turns a request in plain English into the structured brief the
// agents use. With a key, the model fills the same fields through
// website_set_project_brief instead. Anything it cannot read is left out rather
// than guessed, and the page asks the visitor.

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const WORD_NUMBERS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, studio: 0 };

const TASK_WORDS = {
  shelves: ['shelf', 'shelves', 'shelving'],
  tv_mount: ['tv', 'television'],
  door: ['door'],
  tap: ['tap', 'faucet', 'leak'],
  blinds: ['blind', 'blinds', 'curtain'],
  flatpack: ['flat-pack', 'flatpack', 'assemble', 'wardrobe', 'desk'],
};

function iso(d) {
  return d.toISOString().slice(0, 10);
}

function nextWeekday(today, weekday, forceNextWeek) {
  const target = WEEKDAYS.indexOf(weekday);
  if (target < 0) return null;
  const d = new Date(`${today}T00:00:00Z`);
  const current = d.getUTCDay();
  let delta = (target - current + 7) % 7;
  if (delta === 0) delta = 7;
  if (forceNextWeek && delta < 7) delta += 7;
  d.setUTCDate(d.getUTCDate() + delta);
  return iso(d);
}

export function parseBrief(text, { today = iso(new Date()) } = {}) {
  const lower = String(text || '').toLowerCase();
  const brief = { notes: String(text || '').slice(0, 600) };
  const services = [];

  if (/(moving|a move\b|\bmove\b|movers?|removal|relocat)/.test(lower)) services.push('move');
  if (/(clean|end of lease|end-of-lease|deep clean|deep-clean)/.test(lower)) services.push('clean');
  if (/(shelf|shelves|mount|handyman|fix|repair|assemble|flat.?pack|\btap\b|door|tv|blind|drill)/.test(lower)) services.push('repair');
  brief.services = services;

  let date = null;
  const isoMatch = lower.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (isoMatch) date = isoMatch[1];
  const weekdayMatch = lower.match(/(this|next)?\s*(sunday|monday|tuesday|wednesday|thursday|friday|saturday)/);
  if (!date && weekdayMatch) {
    date = nextWeekday(today, weekdayMatch[2], weekdayMatch[1] === 'next');
  }
  if (!date && /\btomorrow\b/.test(lower)) {
    const d = new Date(`${today}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 1);
    date = iso(d);
  }
  if (date) {
    if (services.includes('move')) brief.move_date = date;
    if (services.includes('clean')) brief.clean_date = date;
    if (services.includes('repair')) brief.repair_date = date;
    brief.date = date;
  }

  const bedrooms = lower.match(/(\d)\s*[-\s]?(?:bed|bedroom)/) || lower.match(/(studio|one|two|three|four)[\s-]*(?:bed|bedroom)/);
  if (bedrooms) {
    const raw = bedrooms[1];
    brief.bedrooms = /^\d$/.test(raw) ? Number(raw) : WORD_NUMBERS[raw];
  } else if (/\bstudio\b/.test(lower)) {
    brief.bedrooms = 0;
  }

  const floor = lower.match(/(\d+)(?:st|nd|rd|th)\s*floor/);
  const flights = lower.match(/(\d+)\s*(?:flights?|floors?)\s*(?:of stairs)?/);
  if (floor) brief.stairs_flights = Math.max(0, Number(floor[1]) - 1);
  else if (flights && /stairs|flight/.test(lower)) brief.stairs_flights = Number(flights[1]);
  else if (/\bground floor\b|\bno stairs\b/.test(lower)) brief.stairs_flights = 0;

  const money = lower.match(/\$\s?(\d{2,5})/) || lower.match(/(\d{2,5})\s*(?:dollars|usd|bucks)/) || lower.match(/budget[^\d]{0,14}(\d{2,5})/);
  if (money) brief.budget_total = Number(money[1]);

  // Only record what the visitor actually said. "Not mentioned" stays undefined so
  // the brief panel can show "not stated" instead of inventing "card" or a floor.
  if (/\bcash\b/.test(lower)) brief.cash_ready = true;
  else if (/\b(card|credit card|debit card|bank transfer)\b/.test(lower)) brief.cash_ready = false;
  if (/(flexible|any day|anytime|either day|any weekday|whenever)/.test(lower)) brief.date_flexible = true;

  const tasks = [];
  for (const [id, words] of Object.entries(TASK_WORDS)) {
    if (words.some((w) => lower.includes(w))) tasks.push(id);
  }
  const countMatch = lower.match(/(\d+|one|two|three)\s+(?:shelves|shelf|blinds|doors)/);
  if (tasks.includes('shelves') && countMatch) {
    brief.repair_note = `${countMatch[1]} shelves`;
  }
  if (tasks.length) brief.repair_tasks = tasks;

  // No default bedroom count: a "studio" is 0 and an unstated size stays unknown
  // (the vendor engine falls back to 1 bed when it prices, and the brief says so).
  return brief;
}
