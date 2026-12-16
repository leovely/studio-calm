// SEALED — network layer (Stellar testnet only, no server of our own)
// Reads and writes go through plain fetch with an abort timeout, so a stalled
// request fails visibly instead of freezing the UI. The bundled SDK is used
// only to build, sign and serialise transactions.

export const HORIZON = 'https://horizon-testnet.stellar.org';
export const FRIENDBOT = 'https://friendbot.stellar.org';
export const TESTNET_PASSPHRASE = 'Test SDF Network ; September 2015';
export const FEE = '100000'; // 0.01 XLM cap per operation

export function sdk() {
  return window.StellarSdk;
}

async function request(path, options = {}, ms = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    const res = await fetch(HORIZON + path, {
      ...options,
      signal: controller.signal,
      cache: 'no-store',
      headers: { Accept: 'application/json', ...(options.headers || {}) },
    });
    if (res.status === 404) return null;
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(body.title || `Horizon ${res.status}`);
      err.horizon = body;
      err.status = res.status;
      throw err;
    }
    return body;
  } catch (e) {
    if (e.name === 'AbortError') throw new Error(`Horizon 응답 시간 초과 (${Math.round(ms / 1000)}초)`);
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

export function horizonGet(path, ms) {
  return request(path, {}, ms);
}

/** @returns account record, or null when the account is not funded yet */
export async function loadAccount(g) {
  return horizonGet(`/accounts/${encodeURIComponent(g)}`);
}

export async function accountExists(g) {
  return (await loadAccount(g)) !== null;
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
 * Build, sign and submit a transaction. The signed envelope is posted as a
 * form-encoded `tx` field — the standard Horizon submission endpoint.
 * @param {any} builder TransactionBuilder with operations already added
 * @param {any} keypair signer
 */
export async function submit(builder, keypair) {
  const tx = builder.setTimeout(180).build();
  tx.sign(keypair);
  const hash = tx.hash().toString('hex');
  try {
    const res = await request('/transactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ tx: tx.toXDR() }).toString(),
    }, 20000);
    if (res) return res;
  } catch (e) {
    // The POST may have landed even though the response never arrived: check first.
    const landed = await horizonGet(`/transactions/${hash}`, 10000).catch(() => null);
    if (landed) return landed;
    // Fall back to the SDK's own transport (different connection settings).
    const server = new (sdk().Horizon.Server)(HORIZON);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30000);
    try {
      return await Promise.race([
        server.submitTransaction(tx),
        new Promise((_, reject) => setTimeout(() => reject(new Error('트랜잭션 전송 응답 시간 초과 (30초). 네트워크 상태를 확인한 뒤 새로고침해 주세요.')), 30000)),
      ]);
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error('트랜잭션 전송 실패 (404)');
}

/** Map Horizon/SDK errors into short Korean explanations used by the UI. */
export function explainError(e) {
  if (!e) return '알 수 없는 오류';
  const body = e.horizon || (e.response && e.response.data) || {};
  const codes = (body.extras && body.extras.result_codes) || {};
  const opCodes = codes.operations || [];
  const title = body.title || e.title || '';
  if (title === 'tx_bad_seq' || codes.transaction === 'tx_bad_seq') return '계정 시퀀스가 어긋났습니다. 새로고침 후 다시 시도해 주세요.';
  if (opCodes.includes('op_underfunded') || codes.transaction === 'tx_insufficient_balance') return '잔고가 부족합니다. (마일스톤마다 1 XLM 리저브가 함께 잠깁니다)';
  if (opCodes.includes('op_does_not_exist')) return '해당 Claimable Balance가 이미 수령·회수되었습니다.';
  if (opCodes.includes('op_cannot_claim')) return '아직 수령할 수 없는 시점입니다. (술어: 해제 시각 이전)';
  if (opCodes.includes('op_low_reserve')) return '계정 리저브가 부족합니다.';
  if (opCodes.includes('op_malformed')) return '트랜잭션 형식이 올바르지 않습니다.';
  if (e.status === 404) return '온체인에서 찾을 수 없습니다.';
  if (e.message) return e.message;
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
