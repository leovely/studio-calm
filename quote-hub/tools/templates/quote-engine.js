// Quote engine shared by a vendor's own page and by its action bridge.
//
// All numbers come from the vendor's published rate-card.json. Nothing here
// calls a network service, and no visitor data leaves this origin.

const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const WEEKDAY_NAMES = {
  sun: 'Sunday', mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday',
  thu: 'Thursday', fri: 'Friday', sat: 'Saturday',
};

export async function readRateCard() {
  const url = new URL('../rate-card.json', import.meta.url);
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`Rate card unavailable: HTTP ${res.status}`);
  return res.json();
}

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function addDays(iso, days) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function daysBetween(a, b) {
  const ms = new Date(`${b}T00:00:00Z`) - new Date(`${a}T00:00:00Z`);
  return Math.round(ms / 86400000);
}

const money = (n) => Math.round(n * 100) / 100;

export function availabilityFor(card, date, today = todayISO()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date))) {
    return { ok: false, reason: 'date must be YYYY-MM-DD' };
  }
  const weekday = WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()];
  const slots = card.slots_by_weekday[weekday] ?? 0;
  let next = null;
  for (let i = 1; i <= 7; i += 1) {
    const probe = addDays(date, i);
    const wd = WEEKDAYS[new Date(`${probe}T00:00:00Z`).getUTCDay()];
    if ((card.slots_by_weekday[wd] ?? 0) > 0) { next = probe; break; }
  }
  const status = slots === 0 ? 'closed' : slots === 1 ? 'last_slot' : 'available';
  const shortNotice = daysBetween(today, date) < (card.lead_time_days ?? 0);
  return {
    ok: true,
    date,
    weekday,
    weekday_name: WEEKDAY_NAMES[weekday],
    slots_left: slots,
    status,
    next_available: next,
    short_notice: shortNotice,
    lead_time_days: card.lead_time_days,
  };
}

export async function checkAvailability(date) {
  const card = await readRateCard();
  return availabilityFor(card, date);
}

function moveHours(card, brief) {
  const r = card.rates;
  const bedrooms = Number(brief.bedrooms ?? 1);
  const stairs = Number(brief.stairs_flights ?? 0);
  return Math.max(r.min_hours, 1.5 + 1.2 * bedrooms + 0.5 * stairs);
}

function computeMove(card, brief) {
  const r = card.rates;
  const hours = moveHours(card, brief);
  const labor = hours * r.hourly_rate;
  const stairs = Number(brief.stairs_flights ?? 0) * r.stairs_fee_per_flight;
  const packing = brief.packing && r.packing_hourly ? r.packing_hours * r.packing_hourly : 0;
  const breakdown = [
    { label: 'Call-out and van', amount: money(r.base_fee) },
    { label: `Crew, ${hours.toFixed(1)} h`, amount: money(labor) },
  ];
  if (stairs) breakdown.push({ label: `Stairs, ${brief.stairs_flights} flights`, amount: money(stairs) });
  if (packing) breakdown.push({ label: 'Packing, 1.5 h', amount: money(packing) });
  if (brief.packing && !r.packing_hourly) breakdown.push({ label: 'Packing', amount: 0, note: 'not offered' });
  return { breakdown, base: r.base_fee + labor + stairs + packing };
}

function computeClean(card, brief) {
  const r = card.rates;
  const bedrooms = Number(brief.bedrooms ?? 1);
  const deep = brief.deep_clean === false ? 0 : r.deep_clean_fee;
  const rooms = bedrooms * r.per_bedroom;
  const breakdown = [
    { label: 'Call-out and supplies', amount: money(r.base_fee) },
    { label: `${bedrooms} bedroom${bedrooms === 1 ? '' : 's'}`, amount: money(rooms) },
  ];
  if (deep) breakdown.push({ label: 'End-of-lease / deep clean', amount: money(deep) });
  return { breakdown, base: r.base_fee + rooms + deep };
}

function matchTasks(card, brief) {
  const text = `${brief.notes ?? ''} ${(brief.tasks ?? []).join(' ')}`.toLowerCase();
  const tasks = card.tasks || {};
  const picked = [];
  for (const [id, task] of Object.entries(tasks)) {
    const named = Array.isArray(brief.tasks) && brief.tasks.includes(id);
    const worded = task.keywords.some((k) => text.includes(k));
    if (named || worded) picked.push({ id, ...task });
  }
  return picked;
}

function computeRepair(card, brief) {
  const r = card.rates;
  const tasks = matchTasks(card, brief);
  const labor = tasks.reduce((sum, t) => sum + t.fee, 0);
  const parts = money(labor * (r.parts_pct / 100));
  const breakdown = [{ label: 'Call-out', amount: money(r.callout_fee) }];
  for (const t of tasks) breakdown.push({ label: t.label, amount: money(t.fee) });
  if (parts) breakdown.push({ label: `Parts, ${r.parts_pct}% of labour`, amount: parts });
  if (!tasks.length) breakdown.push({ label: 'No task matched', amount: 0, note: 'the agent must name a job from the catalog' });
  return { breakdown, base: r.callout_fee + labor + parts, tasks };
}

/**
 * Compute one quote.
 * @param {object} card   the vendor's rate card
 * @param {object} args   { brief, counter_offer, cash_ready, date_flexible }
 * @param {object} opts   { today }
 */
export function computeQuote(card, args = {}, opts = {}) {
  const brief = args.brief || {};
  const today = opts.today || todayISO();
  const avail = availabilityFor(card, brief.date, today);
  if (!avail.ok) return { ok: false, reason: avail.reason };

  const r = card.rates;
  const service = card.service;
  const priced = service === 'move' ? computeMove(card, brief)
    : service === 'clean' ? computeClean(card, brief)
      : computeRepair(card, brief);

  const breakdown = priced.breakdown.slice();
  const conditions = [];
  const weekend = ['sat', 'sun'].includes(avail.weekday);
  let multiplier = 1;
  if (weekend && r.weekend_multiplier && r.weekend_multiplier !== 1) {
    multiplier *= r.weekend_multiplier;
    conditions.push(card.conditions?.[avail.weekday] || `${avail.weekday_name} premium ${r.weekend_multiplier}×`);
  }
  if (avail.short_notice && r.short_notice_multiplier) {
    multiplier *= r.short_notice_multiplier;
    conditions.push(`Short notice (under ${card.lead_time_days} days): ${r.short_notice_multiplier}×`);
  }
  const subtotal = money(priced.base);
  let total = subtotal;
  if (multiplier !== 1) {
    const delta = money(subtotal * (multiplier - 1));
    breakdown.push({ label: `Rate adjustment ×${money(multiplier)}`, amount: delta });
    total = money(subtotal + delta);
  }

  const discounts = [];
  let discountTotal = 0;
  if (args.counter_offer) {
    const cashPct = card.discounts?.cash_pct || 0;
    const flexPct = card.discounts?.flexible_date_pct || 0;
    if (cashPct && args.cash_ready) {
      const amount = money(total * (cashPct / 100));
      discounts.push({ label: `Cash on the day, ${cashPct}%`, pct: cashPct, amount: -amount });
      discountTotal += amount;
    }
    if (flexPct && args.date_flexible) {
      const amount = money(total * (flexPct / 100));
      discounts.push({ label: `Flexible date, ${flexPct}%`, pct: flexPct, amount: -amount });
      discountTotal += amount;
    }
    if (!discounts.length) {
      conditions.push('No counter-offer discount applies without cash payment or a flexible date.');
    }
  }
  total = money(total - discountTotal);
  if (discounts.length) {
    /* Each discount is also a breakdown line, so the printed lines always add up to
       the total: subtotal + adjustments - discounts = total. */
    for (const d of discounts) breakdown.push({ label: d.label, amount: d.amount });
  }

  const revision = args.counter_offer ? 2 : 1;
  const quoteId = [
    card.vendor_id,
    String(brief.date).replaceAll('-', ''),
    `r${revision}`,
    service === 'move' ? `${Number(brief.bedrooms ?? 1)}br-${Number(brief.stairs_flights ?? 0)}fl` : '',
    service === 'clean' ? `${Number(brief.bedrooms ?? 1)}br` : '',
    service === 'repair' ? (priced.tasks || []).map((t) => t.id).join('+') : '',
  ].filter(Boolean).join('-');

  return {
    ok: true,
    quote_id: quoteId,
    vendor_id: card.vendor_id,
    vendor: card.vendor,
    service,
    currency: card.currency,
    revision,
    counter_offer: Boolean(args.counter_offer),
    total,
    subtotal,
    discount_total: discountTotal,
    breakdown,
    discounts,
    availability: avail,
    rating: card.rating,
    reviews: card.reviews,
    validity_days: card.validity_days,
    conditions: conditions.filter(Boolean),
    notes: card.notes || [],
    tasks: priced.tasks ? priced.tasks.map((t) => ({ id: t.id, label: t.label, fee: t.fee })) : undefined,
    issued_at: new Date().toISOString(),
  };
}

export async function quoteService(args = {}, opts = {}) {
  const card = await readRateCard();
  return computeQuote(card, args, opts);
}
