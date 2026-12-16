// SEALED — deal model and on-chain actions (classic operations only).
import { sdk, loadAccount, horizonGet, submit, FEE, TESTNET_PASSPHRASE } from './network.js?v=20261216d';
import { claimantsFor } from './predicates.js?v=20261216d';

/** Build an SDK Account from a Horizon account record so TransactionBuilder can use it. */
async function accountFor(g) {
  const record = await loadAccount(g);
  if (!record) throw new Error('지갑 계정이 아직 개설되지 않았습니다. Friendbot 충전이 필요합니다.');
  return new (sdk().Account)(record.account_id, record.sequence);
}

export const MILESTONE_TEMPLATE = [
  { key: 'deposit', label: '계약금', ratio: 0.3 },
  { key: 'shoot', label: '촬영', ratio: 0.4 },
  { key: 'deliver', label: '납품', ratio: 0.3 },
];

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/** 8-char deal id: 'SEAL' + 4 base32 chars -> fits in a 28-byte Memo.text */
export function newDealId(rand = Math.random) {
  let s = 'SEAL';
  for (let i = 0; i < 4; i += 1) s += B32[Math.floor(rand() * 32)];
  return s;
}

export function amount7(xlm) {
  const s = String(xlm).trim();
  const m = /^(\d+)(?:\.(\d{1,7}))?$/.exec(s);
  if (!m) {
    const n = Number(s);
    if (Number.isFinite(n) && n <= 0) throw new Error('금액은 0보다 커야 합니다.');
    throw new Error('금액은 소수점 7자리까지만 가능합니다.');
  }
  const int = m[1];
  const frac = (m[2] || '').padEnd(7, '0');
  if (Number(int) === 0 && Number(frac) === 0) throw new Error('금액은 0보다 커야 합니다.');
  return `${int}.${frac}`;
}

export function totalAmount(milestones) {
  return milestones.reduce((sum, m) => sum + Number(m.amount), 0);
}

/** base64url without padding — safe in a URL fragment */
export function encodeDeal(deal) {
  const json = JSON.stringify(deal);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeDeal(str) {
  const b64 = str.replace(/-/g, '+').replace(/_/g, '/');
  const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
  const bin = atob(b64 + pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return JSON.parse(new TextDecoder().decode(bytes));
}

/**
 * Create the whole deal in ONE transaction: 3 createClaimableBalance operations.
 * Atomic by construction — if any operation fails the transaction fails.
 */
export async function depositDeal(deal, brandKeypair) {
  const S = sdk();
  const account = await accountFor(brandKeypair.publicKey());
  const builder = new S.TransactionBuilder(account, {
    fee: FEE,
    networkPassphrase: TESTNET_PASSPHRASE,
  });
  deal.milestones.forEach((m) => {
    builder.addOperation(S.Operation.createClaimableBalance({
      asset: S.Asset.native(),
      amount: amount7(m.amount),
      claimants: claimantsFor(deal.creator.g, deal.brand.g, Number(m.unlockTs)),
    }));
  });
  builder.addMemo(S.Memo.text(`SEAL:${deal.id}`));
  const res = await submit(builder, brandKeypair);
  let balanceIds = await resolveCreatedBalances(deal, res.ledger);
  // Horizon's balance index can lag a moment behind the ledger close
  for (let attempt = 0; attempt < 3 && balanceIds.some((id) => !id); attempt += 1) {
    await new Promise((r) => setTimeout(r, 1500));
    balanceIds = await resolveCreatedBalances(deal, res.ledger);
 }
  return { hash: res.hash, ledger: res.ledger, balanceIds };
}

/**
 * Find the claimable balances this deposit created.
 * Horizon does not expose the creating transaction, so we match the records that
 * were last modified in the deposit's ledger, by amount AND by the creator's
 * unlock time (the predicate's abs_before). Each milestone is then uniquely
 * identified even when two milestones share the same amount.
 */
export async function resolveCreatedBalances(deal, ledger) {
  const body = await horizonGet(`/claimable_balances?claimant=${encodeURIComponent(deal.creator.g)}&limit=50&order=desc`, 15000);
  const records = body && body._embedded ? body._embedded.records : [];
  const sameLedger = records.filter((r) => String(r.last_modified_ledger) === String(ledger));
  const pool = sameLedger.length ? sameLedger : records.slice(0, 5);
  return deal.milestones.map((m) => {
    const hit = pool.find((r) => {
      if (Number(r.amount) !== Number(m.amount)) return false;
      const mine = (r.claimants || []).find((c) => c.destination === deal.creator.g);
      const abs = absBeforeFromApi(mine && mine.predicate);
      return abs === null ? pool.length === 1 : Number(abs) === Number(m.unlockTs);
    });
    return hit ? hit.id : null;
  });
}

/**
 * Horizon serialises predicates as JSON, for example
 * {not: {abs_before: "2026-12-16T02:50:00Z", abs_before_epoch: "1797389400"}}.
 * Returns unix seconds as a string.
 */
export function absBeforeFromApi(predicate) {
  if (!predicate || typeof predicate !== 'object') return null;
  if (predicate.abs_before_epoch) return String(predicate.abs_before_epoch);
  if (predicate.absBefore) return String(predicate.absBefore);
  if (predicate.abs_before) {
    const ms = Date.parse(predicate.abs_before);
    return Number.isNaN(ms) ? null : String(Math.floor(ms / 1000));
  }
  if (predicate.not) return absBeforeFromApi(predicate.not);
  return null;
}

/**
 * Claim one milestone.
 * @param {string} balanceId
 * @param {any} signerKeypair creator (or brand for a cancel)
 * @param {{type:'text'|'hash', value:string|Uint8Array}} memo
 */
export async function claimBalance(balanceId, signerKeypair, memo) {
  const S = sdk();
  const account = await accountFor(signerKeypair.publicKey());
  const builder = new S.TransactionBuilder(account, {
    fee: FEE,
    networkPassphrase: TESTNET_PASSPHRASE,
  });
  builder.addOperation(S.Operation.claimClaimableBalance({ balanceId }));
  if (memo && memo.type === 'hash') builder.addMemo(S.Memo.hash(memo.value));
  else if (memo && memo.type === 'text') builder.addMemo(S.Memo.text(memo.value));
  const res = await submit(builder, signerKeypair);
  return { hash: res.hash, ledger: res.ledger };
}

export function buildDealLink(deal) {
  const base = location.origin + location.pathname.replace(/index\.html$/, '');
  return `${base}#d=${encodeDeal(deal)}`;
}
