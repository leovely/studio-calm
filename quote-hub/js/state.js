// The page's own data: the brief, the offers vendor agents returned, the ranking
// and any reservation. Only this page reads and writes it; an agent reaches it
// through the site actions in site-actions.js.
//
// One request owns one round of quotes. `startRequest()` opens a new round and
// drops the previous brief and offers, so a second question never inherits the
// first one's vendors, dates or total. Every offer carries the request id it
// belongs to, and the ranking only reads offers from the open round.

const SERVICES = ['move', 'clean', 'repair'];

const round2 = (n) => Math.round(n * 100) / 100;

/**
 * The best-scoring set of one offer per service whose total still fits the budget.
 * Returns null when no combination fits, so the caller can show the best available.
 */
function bestCombination(services, names, budget) {
  let best = null;
  const walk = (i, picks, total, score) => {
    if (i === names.length) {
      if (total > budget + 1e-9) return;
      if (!best || score > best.score + 1e-9
        || (Math.abs(score - best.score) < 1e-9 && total < best.total)) {
        best = { picks: picks.slice(), total, score };
      }
      return;
    }
    for (const offer of services[names[i]].ranked) {
      walk(i + 1, picks.concat(offer), round2(total + offer.total), score + offer.score);
    }
  };
  walk(0, [], 0, 0);
  if (!best) return null;
  return Object.fromEntries(names.map((name, i) => [name, best.picks[i]]));
}

const pick = (offer) => ({
  quote_id: offer.quote_id,
  vendor: offer.vendor,
  vendor_id: offer.vendor_id,
  service: offer.service,
  total: offer.total,
  currency: offer.currency,
  rating: offer.rating,
  reviews: offer.reviews,
  revision: offer.revision,
  counter_offer: offer.counter_offer,
  discounts: offer.discounts,
  availability: offer.availability,
  validity_days: offer.validity_days,
  conditions: offer.conditions,
  breakdown: offer.breakdown,
});

export class QuoteState {
  constructor() {
    this.requestId = 0;
    this.brief = { services: [] };
    this.offers = { move: [], clean: [], repair: [] };
    this.reservations = [];
    this.updatedAt = Date.now();
  }

  snapshot() {
    return {
      ok: true,
      request_id: this.requestId,
      brief: this.brief,
      offers: this.offers,
      reservations: this.reservations,
      counts: Object.fromEntries(SERVICES.map((s) => [s, this.offers[s].length])),
      updated_at: new Date(this.updatedAt).toISOString(),
    };
  }

  /**
   * Open a new request. The previous round's offers, brief values and hold
   * buttons go away; the reservations already made stay on the page as history.
   */
  startRequest({ notes = '' } = {}) {
    this.requestId += 1;
    this.brief = notes ? { services: [], notes: String(notes).slice(0, 600) } : { services: [] };
    this.offers = { move: [], clean: [], repair: [] };
    this.updatedAt = Date.now();
    return { ok: true, request_id: this.requestId, brief: this.brief };
  }

  setBrief(patch = {}) {
    const next = { ...this.brief };
    if (Array.isArray(patch.services)) {
      next.services = patch.services.filter((s) => SERVICES.includes(s));
    }
    for (const key of ['move_date', 'clean_date', 'repair_date', 'date', 'notes', 'repair_note']) {
      if (typeof patch[key] === 'string' && patch[key].trim()) next[key] = patch[key].trim();
    }
    for (const key of ['bedrooms', 'stairs_flights', 'budget_total']) {
      if (patch[key] !== undefined && patch[key] !== null && patch[key] !== '') {
        const value = Number(patch[key]);
        if (Number.isFinite(value) && value >= 0) next[key] = value;
      }
    }
    for (const key of ['cash_ready', 'date_flexible', 'packing', 'deep_clean']) {
      if (patch[key] !== undefined) next[key] = Boolean(patch[key]);
    }
    if (Array.isArray(patch.repair_tasks)) next.repair_tasks = patch.repair_tasks.slice(0, 8);
    if (patch.deep_clean === undefined && next.services.includes('clean')) next.deep_clean = true;
    this.brief = next;
    this.updatedAt = Date.now();
    return { ok: true, brief: this.brief };
  }

  recordOffer(offer) {
    if (!offer || typeof offer !== 'object' || offer.ok === false) {
      return { ok: false, reason: offer?.reason || 'the vendor returned no quote' };
    }
    if (!SERVICES.includes(offer.service)) return { ok: false, reason: `unknown service: ${offer.service}` };
    if (typeof offer.total !== 'number') return { ok: false, reason: 'the quote has no total' };
    const list = this.offers[offer.service];
    const index = list.findIndex((o) => o.vendor_id === offer.vendor_id && o.request_id === this.requestId);
    const history = index >= 0 ? [...(list[index].history || [pick(list[index])]), pick(offer)] : [pick(offer)];
    const record = { ...pick(offer), request_id: this.requestId, history };
    if (index >= 0) list[index] = record;
    else list.push(record);
    this.updatedAt = Date.now();
    return { ok: true, offer: record, offers: list.length, replaced: index >= 0 };
  }

  /** Offers recorded for the request that is open right now. */
  currentOffers(service) {
    return this.offers[service].filter((o) => o.request_id === this.requestId);
  }

  /** quote_id → the hold that already exists for it, so a second tap cannot duplicate it. */
  holdsByQuote() {
    const map = new Map();
    for (const r of this.reservations) if (r.status === 'held') map.set(r.quote_id, r);
    return map;
  }

  rank({ budget_total } = {}) {
    const budget = Number(budget_total ?? this.brief.budget_total ?? 0) || 0;
    const out = {
      ok: true,
      request_id: this.requestId,
      budget: budget || null,
      services: {},
      best_by_service: {},
      recommended_total: 0,
      first_quotes_total: 0,
      summary: '',
    };
    for (const service of SERVICES) {
      const offers = this.currentOffers(service);
      if (!offers.length) continue;
      const available = offers.filter((o) => o.availability?.status !== 'closed');
      const unavailable = offers.filter((o) => o.availability?.status === 'closed');
      const minTotal = available.length ? Math.min(...available.map((o) => o.total)) : 0;
      const ranked = available.map((o) => {
        // 45 price · 30 can it serve your date · 25 rating, so a much cheaper crew
        // with a much weaker record does not win on price alone.
        const priceScore = minTotal ? 45 * (minTotal / o.total) : 0;
        const dateScore = 30;
        const ratingScore = Math.min(25, Math.max(0, (o.rating - 4) * 25));
        return { ...pick(o), score: Math.round((priceScore + dateScore + ratingScore) * 10) / 10 };
      }).sort((a, b) => b.score - a.score || a.total - b.total);
      out.services[service] = {
        ranked,
        unavailable: unavailable.map((o) => ({
          vendor: o.vendor,
          total: o.total,
          status: o.availability?.status,
          weekday_name: o.availability?.weekday_name,
          next_available: o.availability?.next_available,
          reason: `${o.availability?.weekday_name || 'that day'}: ${o.availability?.status === 'closed' ? 'closed' : o.availability?.status}`,
        })),
      };
      const firstTotals = available.map((o) => (o.history?.[0]?.total ?? o.total));
      if (firstTotals.length) out.first_quotes_total = round2(out.first_quotes_total + Math.min(...firstTotals));
    }

    const priced = Object.keys(out.services).filter((s) => out.services[s].ranked.length);
    if (priced.length) {
      // A budget is a constraint, not a label: pick the best combination that fits
      // it, and only fall back to the best-scoring one when nothing fits.
      const withinBudget = budget ? bestCombination(out.services, priced, budget) : null;
      const picks = withinBudget || Object.fromEntries(priced.map((s) => [s, out.services[s].ranked[0]]));
      out.best_by_service = picks;
      out.recommended_total = round2(priced.reduce((sum, s) => sum + picks[s].total, 0));
      out.fits_budget = Boolean(budget) ? out.recommended_total <= budget : null;
    }

    const services = Object.keys(out.best_by_service);
    if (services.length) {
      const parts = services.map((s) => `${s}: ${out.best_by_service[s].vendor} $${out.best_by_service[s].total}`);
      out.summary = `Best per service: ${parts.join(' · ')}. Recommended total $${out.recommended_total}`
        + (out.budget ? ` against a $${out.budget} budget (${out.recommended_total <= out.budget ? 'under' : 'over'} by $${Math.abs(round2(out.budget - out.recommended_total))}).` : '.');
      out.verdict = out.budget
        ? (out.recommended_total <= out.budget ? 'within_budget' : 'over_budget')
        : 'no_budget';
      out.over_by = out.budget ? Math.max(0, round2(out.recommended_total - out.budget)) : 0;
      out.under_by = out.budget ? Math.max(0, round2(out.budget - out.recommended_total)) : 0;
    } else {
      out.summary = 'No vendor agent has quoted yet.';
      out.verdict = 'no_offers';
      out.over_by = 0;
      out.under_by = 0;
    }
    return out;
  }

  reserve({ quote_id, date, name }) {
    let found = null;
    for (const service of SERVICES) {
      const offer = this.currentOffers(service).find((o) => o.quote_id === quote_id);
      if (offer) found = offer;
    }
    if (!found) return { ok: false, reason: `no quote with id ${quote_id}` };
    if (found.availability?.status === 'closed') {
      return { ok: false, reason: `${found.vendor} cannot serve ${date}; ask for its next available date.` };
    }
    if (!name || !String(name).trim()) return { ok: false, reason: 'a name is needed for the reservation' };
    const already = this.holdsByQuote().get(quote_id);
    if (already) return { ok: true, already: true, reservation: already };
    const code = `HL-${Math.random().toString(36).slice(2, 6).toUpperCase()}${new Date().getDate().toString().padStart(2, '0')}`;
    const reservation = {
      code,
      quote_id,
      request_id: this.requestId,
      vendor: found.vendor,
      service: found.service,
      date,
      total: found.total,
      name: String(name).trim().slice(0, 60),
      at: new Date().toISOString(),
      status: 'held',
    };
    this.reservations.push(reservation);
    this.updatedAt = Date.now();
    return { ok: true, reservation };
  }
}
