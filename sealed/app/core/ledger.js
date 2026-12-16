// SEALED — read the on-chain state of a deal.
import { server, withTimeout } from './network.js?v=20261216c';

export async function balancesFor(claimant) {
  const page = await withTimeout(
    server().claimableBalances().claimant(claimant).limit(50).order('desc').call(),
    20000,
    '잔액 조회',
  );
  return page.records;
}

export async function balanceById(id) {
  try {
    return await withTimeout(server().claimableBalances().claimableBalance(id).call(), 20000, '잔액 조회');
  } catch (e) {
    if (e && e.response && e.response.status === 404) return null;
    throw e;
  }
}

export async function readTransaction(hash) {
  const tx = await withTimeout(server().transactions().transaction(hash).call(), 20000, '트랜잭션 조회');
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
