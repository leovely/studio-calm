// SEALED — claim predicates.
// Invariant: for every milestone the brand can reclaim strictly before unlock,
// and the creator can claim from unlock onwards, forever. The two windows
// cover all of time, so no money can ever be locked permanently.

import { sdk } from './network.js';

/** creator side: NOT(BEFORE unlock) === unlock <= t < ∞ */
export function after(tsSeconds) {
  const S = sdk();
  return S.ClaimPredicate.predicateNot(S.ClaimPredicate.predicateBeforeAbsoluteTime(String(tsSeconds)));
}

/** brand side: BEFORE unlock === 0 <= t < unlock */
export function before(tsSeconds) {
  const S = sdk();
  return S.ClaimPredicate.predicateBeforeAbsoluteTime(String(tsSeconds));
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
  const d = new Date(Number(tsSeconds) * 1000);
  return d.toISOString();
}

/** Human readable Korean/KST label for a unix timestamp. */
export function labelKst(tsSeconds) {
  const d = new Date(Number(tsSeconds) * 1000);
  return d.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short' });
}

/** Structural check used by the UI and the test runner. */
export function describePredicate(pred) {
  if (!pred || typeof pred.switch !== 'function') return 'unknown';
  const type = pred.switch().name; // 'claimPredicateUnconditional' | 'claimPredicateBeforeAbsoluteTime' | 'claimPredicateNot'
  if (type === 'claimPredicateUnconditional') return 'always';
  if (type === 'claimPredicateBeforeAbsoluteTime') return `before:${pred.absBefore()}`;
  if (type === 'claimPredicateNot') return `not(${describePredicate(pred.not().value())})`;
  return type;
}
