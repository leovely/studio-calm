// SEALED — deal model and on-chain actions (classic operations only).
import { sdk, server, submit, FEE, TESTNET_PASSPHRASE } from './network.js';
import { claimantsFor } from './predicates.js';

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

function crc16xmodem(bytes) {
  let crc = 0x0000;
  for (let i = 0; i < bytes.length; i += 1) {
    crc ^= bytes[i] << 8;
    for (let j = 0; j < 8; j += 1) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc & 0xffff;
}

/** strkey 'B...' for a claimable balance hash (version byte 0x00 + 32-byte hash + CRC16) */
export function claimableBalanceIdToString(hashBytes) {
  const S = sdk();
  const bytes32 = Uint8Array.from(hashBytes).subarray(0, 32);
  if (S.StrKey && typeof S.StrKey.encodeClaimableBalance === 'function') {
    try {
      const enc = S.StrKey.encodeClaimableBalance(bytes32);
      if (typeof enc === 'string' && enc.length > 0) return enc;
    } catch (e) { /* fall through to the manual encoder below */ }
  }
  const payload = new Uint8Array(1 + 32);
  payload[0] = 0x00;
  payload.set(bytes32, 1);
  const crc = crc16xmodem(payload);
  const full = new Uint8Array(payload.length + 2);
  full.set(payload, 0);
  full[payload.length] = crc & 0xff;
  full[payload.length + 1] = (crc >> 8) & 0xff;
  let bits = 0;
  let value = 0;
  let out = '';
  for (let i = 0; i < full.length; i += 1) {
    value = (value << 8) | full[i];
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

/**
 * Create the whole deal in ONE transaction: 3 createClaimableBalance operations.
 * Atomic by construction — if any operation fails the transaction fails.
 */
export async function depositDeal(deal, brandKeypair) {
  const S = sdk();
  const account = await server().loadAccount(brandKeypair.publicKey());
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
  const balanceIds = await resolveCreatedBalances(deal, res.ledger);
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
  const page = await server().claimableBalances().claimant(deal.creator.g).limit(50).order('desc').call();
  const sameLedger = page.records.filter((r) => String(r.last_modified_ledger) === String(ledger));
  const pool = sameLedger.length ? sameLedger : page.records.slice(0, 5);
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

/** Horizon serialises predicates as JSON: {unconditional:true} | {not:{abs_before:"..."}} | {abs_before:"..."} */
export function absBeforeFromApi(predicate) {
  if (!predicate || typeof predicate !== 'object') return null;
  if (predicate.abs_before) return String(predicate.abs_before);
  if (predicate.absBefore) return String(predicate.absBefore);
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
  const account = await server().loadAccount(signerKeypair.publicKey());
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
