// SEALED — network layer (Stellar testnet only, no server of our own)
// All on-chain truth is read from Horizon; nothing is custodied by this app.

export const HORIZON = 'https://horizon-testnet.stellar.org';
export const FRIENDBOT = 'https://friendbot.stellar.org';
export const TESTNET_PASSPHRASE = 'Test SDF Network ; September 2015';
export const FEE = '100000'; // 0.01 XLM cap per operation — measured testnet p50 is far below

/** @returns {any} stellar-sdk Horizon server */
export function server() {
  return new window.StellarSdk.Horizon.Server(HORIZON, { allowHttp: false });
}

export function sdk() {
  return window.StellarSdk;
}

/** Fail fast instead of hanging when a Horizon request never settles. */
export function withTimeout(promise, ms = 20000, label = 'Horizon') {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} 응답 시간 초과 (${Math.round(ms / 1000)}초)`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export async function loadAccount(g) {
  return withTimeout(server().loadAccount(g), 20000, '계정 조회');
}

export async function accountExists(g) {
  try {
    await loadAccount(g);
    return true;
  } catch (e) {
    if (e && e.response && e.response.status === 404) return false;
    throw e;
  }
}

export async function fundWithFriendbot(g) {
  const res = await fetch(`${FRIENDBOT}/?addr=${encodeURIComponent(g)}`, { method: 'GET' });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Friendbot ${res.status}: ${body.slice(0, 160)}`);
  }
  return res.json();
}

/**
 * Build, sign and submit a transaction.
 * @param {any} builder TransactionBuilder with operations already added
 * @param {any} keypair signer
 */
export async function submit(builder, keypair) {
  const tx = builder.setTimeout(180).build();
  tx.sign(keypair);
  const res = await withTimeout(server().submitTransaction(tx), 30000, '트랜잭션 전송');
  return res;
}

/** Map raw Horizon/SDK errors into short Korean explanations used by the UI. */
export function explainError(e) {
  const title = (e && e.title) || '';
  const extras = (e && e.response && e.response.data && e.response.data.extras) || null;
  const codes = extras && extras.result_codes ? extras.result_codes : null;
  const txCode = codes && codes.transaction;
  const opCodes = (codes && codes.operations) || [];
  if (title === 'tx_bad_seq') return '계정 시퀀스가 어긋났습니다. 새로고침 후 다시 시도해 주세요.';
  if (title === 'op_underfunded' || opCodes.includes('op_underfunded')) return '잔고가 부족합니다. (마일스톤마다 1 XLM 리저브가 함께 잠깁니다)';
  if (opCodes.includes('op_does_not_exist')) return '해당 Claimable Balance가 이미 수령·회수되었습니다.';
  if (opCodes.includes('op_cannot_claim')) return '아직 수령할 수 없는 시점입니다. (술어: 해제 시각 이전)';
  if (opCodes.includes('op_low_reserve')) return '계정 리저브가 부족합니다.';
  if (e && e.response && e.response.status === 404) return '온체인에서 찾을 수 없습니다.';
  if (e && e.message) return e.message;
  return String(e);
}

export function explorerTx(hash) {
  return `https://stellar.expert/explorer/testnet/tx/${hash}`;
}

export function explorerBalance(id) {
  return `https://stellar.expert/explorer/testnet/claimable-balance/${id}`;
}

export function explorerAccount(g) {
  return `https://stellar.expert/explorer/testnet/account/${g}`;
}
