// SEALED — claim predicates.
// Invariant: for every milestone the brand can reclaim strictly before unlock,
// and the creator can claim from unlock onwards, forever. The two windows
// cover all of time, so no money can ever be locked permanently.

import { sdk } from './network.js?v=20261216c';

function xdrPred() {
  const S = sdk();
  return S.xdr.ClaimPredicate;
}

/** brand side: BEFORE unlock === 0 <= t < unlock */
export function before(tsSeconds) {
  const P = xdrPred();
  const ts = BigInt(String(Math.floor(Number(tsSeconds))));
  if (typeof P.claimPredicateBeforeAbsoluteTime === 'function') {
    return P.claimPredicateBeforeAbsoluteTime(ts);
  }
  // older stellar-base: class-based helper
  const S = sdk();
  if (S.ClaimPredicate) return S.ClaimPredicate.predicateBeforeAbsoluteTime(String(ts));
  throw new Error('이 SDK에서 시간 술어를 만들 수 없습니다.');
}

/** creator side: NOT(BEFORE unlock) === unlock <= t < ∞ */
export function after(tsSeconds) {
  const inner = before(tsSeconds);
  const P = xdrPred();
  if (typeof P.claimPredicateNot === 'function') return P.claimPredicateNot(inner);
  const S = sdk();
  if (S.ClaimPredicate) return S.ClaimPredicate.predicateNot(inner);
  throw new Error('이 SDK에서 NOT 술어를 만들 수 없습니다.');
}

/**
 * @param {string} creatorG creator public key
 * @param {string} brandG brand public key
 * @param {number} unlockTs unix seconds
 */
export function claimantsFor(creatorG, brandG, unlockTs) {
  const S = sdk();
  return [new S.Claimant(creatorG, after(unlockTs)), new S.Claimant(brandG, before(unlockTs))];
}

/** datetime-local string (browser local time) -> unix seconds */
export function toEpoch(localDateTime) {
  const ms = new Date(localDateTime).getTime();
  if (Number.isNaN(ms)) throw new Error('시각 형식이 올바르지 않습니다.');
  return Math.floor(ms / 1000);
}

export function fromEpoch(tsSeconds) {
  return new Date(Number(tsSeconds) * 1000).toISOString();
}

/** Human readable KST label for a unix timestamp. */
export function labelKst(tsSeconds) {
  const d = new Date(Number(tsSeconds) * 1000);
  return d.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short' });
}

const predType = (pred) => String(pred && pred.type ? pred.type : '');

/** Structural description used by the UI and the test runner. */
export function describePredicate(pred) {
  if (!pred) return 'unknown';
  const t = predType(pred);
  if (t === 'claimPredicateUnconditional') return 'always';
  if (t === 'claimPredicateBeforeAbsoluteTime') return `before:${String(pred.absBefore)}`;
  if (t === 'claimPredicateNot') {
    const inner = pred.notPredicate || pred.not;
    return `not(${describePredicate(inner)})`;
  }
  return t || 'unknown';
}
