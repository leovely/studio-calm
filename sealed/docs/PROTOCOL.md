# SEALED protocol

Everything here uses **classic Stellar operations only** — no Soroban contract, no build step,
no server. The ledger holds the money; the app only builds and signs transactions.

## 1. Deal = 3 milestones, 2 claimants each

A deal has three milestones: `deposit` (계약금), `shoot` (촬영), `deliver` (납품). Each milestone
`m` has an amount `A_m` and an unlock time `D_m` (unix seconds, from the datetime the brand picks).

For each milestone the brand creates one claimable balance with exactly two claimants:

| Claimant | Predicate (XDR) | Human form | Who can claim when |
| --- | --- | --- | --- |
| Creator `G_c` | `NOT(BEFORE_ABSOLUTE_TIME(D_m))` | `not(before:D_m)` | from `D_m` onwards, forever |
| Brand `G_b` | `BEFORE_ABSOLUTE_TIME(D_m)` | `before:D_m` | only before `D_m` |

`[0, D_m)` ∪ `[D_m, ∞)` covers **all of time**. There is no instant at which neither party can
claim, so funds can never be stranded — the failure mode Stellar's own documentation warns about
("a claimable balance with predicates that are never satisfied has no recovery mechanism") is
removed by construction.

## 2. Transactions

| Step | Operations | Signer | Memo | Result |
| --- | --- | --- | --- | --- |
| ① Deposit | `createClaimableBalance` ×3 in **one** transaction | brand | `SEAL:<dealId>` (text) | 3 balance IDs; all three exist or none do (atomic) |
| ② Claim | `claimClaimableBalance` ×1 | creator | `INV:<dealId>` for deposit/shoot, **`MEMO_HASH = SHA-256(file)`** for deliver | balance moves to the creator account |
| ③ Reclaim | `claimClaimableBalance` ×1 | brand | `CANCEL:<dealId>` | succeeds only while `now < D_m` |
| ④ Invite (optional) | `createAccount` | brand | — | lets a creator start with no account (testnet uses Friendbot) |

`dealId` is `SEAL` + 4 base32 chars (8 bytes), so `SEAL:<id>` fits in a 28-byte `Memo.text`.
The delivery memo is a 32-byte `MEMO_HASH` — the file digest itself, not a pointer.

Fees: the app sets `fee = 100000` stroops (0.01 XLM) per operation, far above the measured testnet
median, then caps the transaction with `setTimeout(180)`.

## 3. Reserves (the honest cost)

| Item | Amount |
| --- | --- |
| Claimable balance entry | 1 XLM per balance (2 claimants × 0.5 XLM base reserve) |
| 3-milestone deal | **3 XLM locked** until each balance is claimed or reclaimed, then returned |
| Transaction fees | 0.01 XLM cap per operation |
| Account reserve | 1 XLM per account (creator account, if newly created) |

For a 100 XLM deal the working capital is therefore ~103 XLM; the 3 XLM come back when the deal
settles. Nothing is paid to a platform.

## 4. State derivation (no database)

`statusOf(balance, D_m)`:

| Ledger state | Meaning | UI |
| --- | --- | --- |
| balance exists, `now < D_m` | money locked, only the brand can take it back | 잠김 · 브랜드 회수 가능 |
| balance exists, `now ≥ D_m` | money locked, only the creator can claim | 수령 가능 · 크리에이터 |
| balance absent | claimed or reclaimed | 정산 완료 |

The deal document (title, parties, amounts, unlock times, balance IDs, deposit tx hash) is carried
in the URL fragment (`#d=base64url(json)`) and mirrored to `localStorage`. It contains **no secret
key**. Anyone can re-derive the state from the balance IDs or by replaying the deposit transaction's
operations — the document is a convenience, not the source of truth.

## 5. Delivery proof

The network enforces *when* money can move (predicates) but nothing about *what* was delivered
(a memo is free-form). SEALED closes the gap at the two edges it can control:

1. The app refuses to send a delivery claim without a file; it hashes the file with `crypto.subtle`
   and sends the digest as `MEMO_HASH`.
2. Any third party can re-hash the same file and compare it with the memo — `verify.html` in the
   browser, or `python3 scripts/verify.py --tx … --file …` from a terminal (standard library only).

So: **time is enforced by the ledger, content by the app plus public verifiability.** This limit is
stated in the app footer and the README rather than hidden.

## 6. Known limits

- No quality dispute resolution. A moderator variant is sketched below but not implemented.
- No wallet integration: demo keys are generated in the browser and stored in `localStorage`
  (testnet only, warning shown permanently).
- Native XLM only. A production rail would use a stablecoin/SEP-24 anchor for KRW on/off ramps.
- The deal link reveals amounts and party addresses to whoever holds it. That is intended
  (the ledger is public anyway), but it is not a confidential channel.
- Testnet only; no mainnet deployment and no real money in this build.

## 7. Extension: moderator predicate (not implemented)

A three-claimant variant keeps the "no permanent lock" property while leaving room for disputes:

| Claimant | Predicate |
| --- | --- |
| Creator | `AND(NOT(BEFORE(D_m)), BEFORE(D_m + 7d))` — claims in a 7-day window after unlock |
| Brand | `BEFORE(D_m)` |
| Moderator | `AND(NOT(BEFORE(D_m + 7d)), NOT(BEFORE(D_m + 7d + 30d)))` — a 30-day dispute window |

The union of the three windows still covers all of time. A fee-bump variant would let a creator
claim with a zero XLM balance (the brand sponsors the fee).

## 8. SDK notes (for anyone cloning this)

The bundled SDK is `@stellar/stellar-sdk` 17.4.0 (UMD, vendored, Apache-2.0). In this version claim
predicates are built from XDR factories:

```js
const before = StellarSdk.xdr.ClaimPredicate.claimPredicateBeforeAbsoluteTime(BigInt(unlockTs));
const after  = StellarSdk.xdr.ClaimPredicate.claimPredicateNot(before);
new StellarSdk.Claimant(creatorG, after);
```

Earlier documentation shows `StellarSdk.ClaimPredicate.predicateBeforeAbsoluteTime(...)`; that class
is not exported by the 17.x UMD bundle, which is why this repository uses the XDR factories and
keeps a fallback for older builds.
