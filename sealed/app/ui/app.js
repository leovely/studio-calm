// SEALED — UI controller (brand / creator / verifier views in one page).
import * as N from '../core/network.js?v=20261216c';
import * as P from '../core/predicates.js?v=20261216c';
import * as D from '../core/deal.js?v=20261216c';
import * as L from '../core/ledger.js?v=20261216c';
import * as H from '../core/hash.js?v=20261216c';

const $ = (id) => document.getElementById(id);
const sdk = () => window.StellarSdk;
const now = () => Math.floor(Date.now() / 1000);

const state = {
  brand: loadKey('brand'),
  creator: loadKey('creator'),
  deal: null,
  fileHash: null,
};

/* ---------------- wallets ---------------- */

function loadKey(role) {
  const secret = localStorage.getItem(`sealed.${role}.secret`);
  if (!secret) return null;
  try {
    return sdk().Keypair.fromSecret(secret);
  } catch (e) {
    return null;
  }
}

function storeKey(role, kp) {
  localStorage.setItem(`sealed.${role}.secret`, kp.secret());
  state[role] = kp;
  renderWallets();
}

async function balanceOf(g) {
  try {
    const acc = await N.loadAccount(g);
    const native = acc.balances.find((b) => b.asset_type === 'native');
    return native ? `${Number(native.balance).toLocaleString('ko-KR')} XLM` : '0 XLM';
  } catch (e) {
    if (e && e.response && e.response.status === 404) return '미개설 (Friendbot 충전 필요)';
    return '조회 실패';
  }
}

function renderWallets() {
  ['brand', 'creator'].forEach((role) => {
    const kp = state[role];
    $(`${role}-addr`).textContent = kp ? kp.publicKey() : '—';
    if (!kp) {
      $(`${role}-bal`).textContent = '지갑 없음';
      return;
    }
    balanceOf(kp.publicKey()).then((text) => { $(`${role}-bal`).textContent = text; });
  });
  if (state.creator) $('creator-input').value = state.creator.publicKey();
  updateButtons();
}

/* ---------------- deal form ---------------- */

function toLocalInput(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function fillTimes(offsetsMin) {
  const base = Date.now();
  ['deposit', 'shoot', 'deliver'].forEach((key, i) => {
    $(`unlock-${key}`).value = toLocalInput(new Date(base + offsetsMin[i] * 60000));
  });
}

function collectDeal() {
  const brandG = state.brand ? state.brand.publicKey() : null;
  const creatorG = $('creator-input').value.trim();
  if (!brandG) throw new Error('브랜드 지갑이 없습니다. 먼저 지갑을 만들어 주세요.');
  if (!creatorG) throw new Error('크리에이터 주소를 입력해 주세요.');
  if (!sdk().StrKey.isValidEd25519PublicKey(creatorG)) throw new Error('크리에이터 주소가 올바른 G… 형식이 아닙니다.');
  if (creatorG === brandG) throw new Error('브랜드와 크리에이터 지갑이 같습니다. 다른 지갑을 사용해 주세요.');
  const milestones = D.MILESTONE_TEMPLATE.map((tpl) => {
    const amount = $('amt-' + tpl.key).value;
    const unlock = $('unlock-' + tpl.key).value;
    if (!unlock) throw new Error(`${tpl.label} 해제 시각을 입력해 주세요.`);
    return {
      key: tpl.key,
      label: tpl.label,
      amount: D.amount7(amount),
      unlockTs: P.toEpoch(unlock),
      balanceId: null,
    };
  });
  return {
    v: 1,
    id: D.newDealId(),
    title: $('deal-title').value.trim() || '무제 딜',
    brand: { name: '브랜드', g: brandG },
    creator: { name: '크리에이터', g: creatorG },
    asset: 'XLM',
    milestones,
    createdAt: new Date().toISOString(),
  };
}

/* ---------------- deposit ---------------- */

async function onDeposit() {
  const btn = $('deposit-btn');
  btn.disabled = true;
  $('deposit-note').textContent = '예치 트랜잭션 서명·전송 중…';
  try {
    const deal = collectDeal();
    const res = await D.depositDeal(deal, state.brand);
    deal.milestones.forEach((m, i) => { m.balanceId = res.balanceIds[i] || null; });
    deal.depositTx = res.hash;
    deal.depositLedger = res.ledger;
    saveDeal(deal);
    openDeal(deal);
    log(`예치 완료 · 3개 마일스톤 원자 예치 (ledger ${res.ledger})`, res.hash);
    $('deposit-note').textContent = `예치 완료 · ${res.hash.slice(0, 12)}…`;
  } catch (e) {
    $('deposit-note').textContent = N.explainError(e);
    log(`예치 실패: ${N.explainError(e)}`);
  } finally {
    btn.disabled = false;
    renderWallets();
  }
}

/* ---------------- deal storage / view ---------------- */

function saveDeal(deal) {
  const all = JSON.parse(localStorage.getItem('sealed.deals') || '{}');
  all[deal.id] = deal;
  localStorage.setItem('sealed.deals', JSON.stringify(all));
  localStorage.setItem('sealed.last', deal.id);
  history.replaceState(null, '', `#d=${D.encodeDeal(deal)}`);
}

function loadDealFromHash() {
  const m = location.hash.match(/d=([^&]+)/);
  if (!m) return null;
  try {
    const deal = D.decodeDeal(m[1]);
    const all = JSON.parse(localStorage.getItem('sealed.deals') || '{}');
    all[deal.id] = deal;
    localStorage.setItem('sealed.deals', JSON.stringify(all));
    localStorage.setItem('sealed.last', deal.id);
    return deal;
  } catch (e) {
    log(`딜 링크를 읽을 수 없습니다: ${e.message}`);
    return null;
  }
}

function lastDeal() {
  const id = localStorage.getItem('sealed.last');
  if (!id) return null;
  const all = JSON.parse(localStorage.getItem('sealed.deals') || '{}');
  return all[id] || null;
}

function openDeal(deal) {
  state.deal = deal;
  $('deal-card').hidden = false;
  $('deal-head').textContent = `${deal.title} · ${deal.id}`;
  const total = D.totalAmount(deal.milestones);
  $('deal-meta').innerHTML = `브랜드 <span class="mono">${deal.brand.g.slice(0, 8)}…</span> → 크리에이터 <span class="mono">${deal.creator.g.slice(0, 8)}…</span> · 총 <b>${total}</b> XLM · 예치 tx <span class="mono">${(deal.depositTx || '').slice(0, 16)}…</span>`;
  renderDeal();
}

async function ensureBalanceIds(deal) {
  if (!deal || deal.milestones.every((m) => m.balanceId)) return;
  try {
    const ids = await D.resolveCreatedBalances(deal, deal.depositLedger);
    deal.milestones.forEach((m, i) => { if (!m.balanceId && ids[i]) m.balanceId = ids[i]; });
    if (deal.milestones.some((m) => m.balanceId)) saveDeal(deal);
  } catch (e) {
    log(`온체인 잔액 확인 실패: ${N.explainError(e)}`);
  }
}

async function renderDeal() {
  const deal = state.deal;
  if (!deal) return;
  await ensureBalanceIds(deal);
  const tbody = $('deal-rows');
  tbody.innerHTML = '';
  for (const m of deal.milestones) {
    const record = m.balanceId ? await L.balanceById(m.balanceId) : null;
    const status = L.statusOf(record, m.unlockTs);
    const tr = document.createElement('tr');
    const mine = {
      creator: state.creator && state.creator.publicKey() === deal.creator.g,
      brand: state.brand && state.brand.publicKey() === deal.brand.g,
    };
    const canClaim = status === 'claimable' && mine.creator;
    const canCancel = status === 'locked' && mine.brand;
    tr.innerHTML = `
      <td>${m.label}<div class="muted mono">${P.labelKst(m.unlockTs)}</div></td>
      <td>${Number(m.amount)} XLM</td>
      <td><span class="pill ${status}">${L.statusLabel(status)}</span></td>
      <td></td>`;
    const cell = tr.lastElementChild;
    if (canClaim) {
      const b = document.createElement('button');
      b.className = 'primary tiny';
      b.textContent = '수령';
      b.onclick = () => doClaim(m);
      cell.appendChild(b);
    } else if (canCancel) {
      const b = document.createElement('button');
      b.className = 'tiny';
      b.textContent = '회수(취소)';
      b.onclick = () => doCancel(m);
      cell.appendChild(b);
    } else {
      const span = document.createElement('span');
      span.className = 'muted';
      span.textContent = status === 'settled' ? '—' : (status === 'claimable' ? '크리에이터 지갑으로만 수령' : '해제 전');
      cell.appendChild(span);
    }
    tbody.appendChild(tr);
  }
}

/* ---------------- claim / cancel ---------------- */

async function doClaim(m) {
  const deal = state.deal;
  let memo;
  if (m.key === 'deliver') {
    if (!state.fileHash) {
      log('납품 수령에는 파일이 필요합니다. 아래에서 납품 파일을 골라 주세요.');
      return;
    }
    memo = { type: 'hash', value: state.fileHash.bytes };
  } else {
    memo = { type: 'text', value: `INV:${deal.id}` };
  }
  try {
    const res = await D.claimBalance(m.balanceId, state.creator, memo);
    log(`${m.label} 수령 완료 (ledger ${res.ledger})${m.key === 'deliver' ? ` · memo=sha256(${state.fileHash.name}) ${state.fileHash.hex.slice(0, 16)}…` : ''}`, res.hash);
    m.claimedTx = res.hash;
    saveDeal(deal);
    renderDeal();
    renderWallets();
  } catch (e) {
    log(`${m.label} 수령 실패: ${N.explainError(e)}`);
  }
}

async function doCancel(m) {
  const deal = state.deal;
  try {
    const res = await D.claimBalance(m.balanceId, state.brand, { type: 'text', value: `CANCEL:${deal.id}` });
    log(`${m.label} 회수 완료 — 해제 전이라 브랜드가 되찾았습니다 (ledger ${res.ledger})`, res.hash);
    m.cancelledTx = res.hash;
    saveDeal(deal);
    renderDeal();
    renderWallets();
  } catch (e) {
    log(`${m.label} 회수 실패: ${N.explainError(e)}`);
  }
}

/* ---------------- log ---------------- */

function log(text, txHash) {
  const box = $('log');
  const div = document.createElement('div');
  div.className = 'entry';
  const time = new Date().toLocaleTimeString('ko-KR');
  div.innerHTML = `<span class="muted">${time}</span> ${text}`;
  if (txHash) {
    const a = document.createElement('a');
    a.href = N.explorerTx(txHash);
    a.target = '_blank';
    a.rel = 'noopener';
    a.textContent = ` · tx ${txHash.slice(0, 12)}…`;
    div.appendChild(a);
  }
  box.appendChild(div);
}

function updateButtons() {
  $('deposit-btn').disabled = !state.brand;
}

/* ---------------- wire up ---------------- */

async function checkNetwork() {
  try {
    const res = await fetch(`${N.HORIZON}/`);
    const info = await res.json();
    $('net-status').textContent = `testnet ledger ${info.history_latest_ledger ?? '—'}`;
  } catch (e) {
    $('net-status').textContent = '네트워크 연결 실패';
  }
}

$('brand-new').onclick = () => { storeKey('brand', sdk().Keypair.random()); log('브랜드 지갑을 새로 만들었습니다. Friendbot으로 충전하세요.'); };
$('creator-new').onclick = () => { storeKey('creator', sdk().Keypair.random()); log('크리에이터 지갑을 새로 만들었습니다. Friendbot으로 충전하세요.'); };
$('brand-fund').onclick = async () => {
  if (!state.brand) return log('브랜드 지갑이 없습니다.');
  try { await N.fundWithFriendbot(state.brand.publicKey()); log('브랜드 지갑 충전 완료 (10,000 XLM)'); renderWallets(); } catch (e) { log(`충전 실패: ${N.explainError(e)}`); }
};
$('creator-fund').onclick = async () => {
  if (!state.creator) return log('크리에이터 지갑이 없습니다.');
  try { await N.fundWithFriendbot(state.creator.publicKey()); log('크리에이터 지갑 충전 완료 (10,000 XLM)'); renderWallets(); } catch (e) { log(`충전 실패: ${N.explainError(e)}`); }
};
$('brand-refresh').onclick = () => renderWallets();
$('creator-refresh').onclick = () => renderWallets();
$('use-creator').onclick = () => { if (state.creator) $('creator-input').value = state.creator.publicKey(); };
$('demo-times').onclick = () => fillTimes([-1, 2, 3]);
$('deposit-btn').onclick = onDeposit;
$('refresh-deal').onclick = () => renderDeal();
$('copy-link').onclick = async () => {
  try {
    await navigator.clipboard.writeText(location.href);
    log('딜 링크를 복사했습니다.');
  } catch (e) {
    log(`복사 실패 — 주소창의 링크를 직접 복사해 주세요. ${location.href}`);
  }
};
$('file-deliver').onchange = async (ev) => {
  const file = ev.target.files && ev.target.files[0];
  if (!file) {
    state.fileHash = null;
    $('file-hash').textContent = '파일을 고르면 해시가 표시됩니다.';
    return;
  }
  state.fileHash = await H.hashFile(file);
  $('file-hash').innerHTML = `<span class="mono">${state.fileHash.hex}</span><br>${state.fileHash.name} · ${state.fileHash.size} bytes`;
};

(async function init() {
  fillTimes([10, 60, 120]);
  renderWallets();
  checkNetwork();
  const fromLink = loadDealFromHash();
  const deal = fromLink || lastDeal();
  if (deal) openDeal(deal);
})();
