// SEALED — read the on-chain state of a deal (plain Horizon REST reads).
import { horizonGet } from './network.js?v=20261216e';

export async function balancesFor(claimant) {
  const body = await horizonGet(`/claimable_balances?claimant=${encodeURIComponent(claimant)}&limit=50&order=desc`, 15000);
  return body && body._embedded ? body._embedded.records : [];
}

export async function balanceById(id) {
  return horizonGet(`/claimable_balances/${encodeURIComponent(id)}`, 15000);
}

export async function readTransaction(hash) {
  const tx = await horizonGet(`/transactions/${encodeURIComponent(hash)}`, 15000);
  if (!tx) throw new Error('트랜잭션을 찾을 수 없습니다.');
  return {
    hash: tx.hash,
    ledger: tx.ledger,
    successful: tx.successful,
    createdAt: tx.created_at,
    memo: tx.memo,
    memoType: tx.memo_type,
    sourceAccount: tx.source_account,
  };
}

/**
 * locked  : unlock time is still in the future -> only the brand can reclaim
 * claimable: unlock time passed -> only the creator can claim
 * settled : the balance is gone from the ledger (claimed or reclaimed)
 */
export function statusOf(balanceRecord, unlockTs, nowSec = Math.floor(Date.now() / 1000)) {
  if (!balanceRecord) return 'settled';
  return Number(nowSec) >= Number(unlockTs) ? 'claimable' : 'locked';
}

export function statusLabel(status) {
  if (status === 'locked') return '잠김 · 브랜드 회수 가능';
  if (status === 'claimable') return '수령 가능 · 크리에이터';
  return '정산 완료';
}
