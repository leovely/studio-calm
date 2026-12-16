# SEALED — delivery-linked escrow on Stellar

**The payment and the proof of delivery are the same transaction.**

Brand deals between a brand and a creator (a shoot, a reel, a pop-up interview) are settled
today over chat and bank transfers, days or weeks after delivery — or not at all. SEALED puts
the money on the Stellar ledger *before* the work starts, releases it by time, and stamps the
delivered file's SHA-256 into the payment memo, so "proof of delivery = payment receipt".

- Live app: https://leovely.github.io/studio-calm/sealed/
- Delivery verifier: https://leovely.github.io/studio-calm/sealed/verify.html
- Test runner (51 assertions): https://leovely.github.io/studio-calm/sealed/tests/
- On-chain evidence: [`docs/EVIDENCE.md`](docs/EVIDENCE.md) · protocol: [`docs/PROTOCOL.md`](docs/PROTOCOL.md)

No smart contract, no server, no custody. Only classic Stellar operations
(`createClaimableBalance` / `claimClaimableBalance`) with claim predicates and a memo.

## Who it is for

| Party | Today | With SEALED |
| --- | --- | --- |
| Creator (solo videographer, UGC creator) | Chases invoices for 30–90 days; unpaid work | Money is already locked before the shoot; claims it in 5 seconds when the milestone opens |
| Brand (retail, restaurant, agency) | Platform fees, deposits held by a middleman | Locks funds per deal only; can still reclaim any milestone that has not started |
| Third party (tax office, bank, dispute) | Proof is screenshots and chat logs | Delivery hash, timestamp, amount and recipient live on a public ledger, verifiable by anyone |

## How to run it

```bash
# 1. serve the static folder (no build, no npm, no dependencies to install)
cd sealed && python3 -m http.server 8080
#    -> open http://localhost:8080

# 2. (optional) verify a payment from the command line, standard library only
python3 scripts/verify.py --tx <transaction hash> --file <delivered file>
```

On first use press **새 지갑** for the brand and creator wallets, then **Friendbot 충전**
(10,000 testnet XLM, free faucet), fill the deal, and press **예치하고 딜 링크 만들기**.
Everything else — claiming, reclaiming, the verifier and the tests — works from the same page.

Requirements: a modern browser and (for the CLI verifier) Python 3.10+. Testnet only.

## What actually happens on-chain

A deal is three milestones (deposit / shoot / delivery). Each milestone becomes one
**claimable balance** with two claimants:

| Claimant | Predicate | Meaning |
| --- | --- | --- |
| Creator | `NOT(BEFORE_ABSOLUTE_TIME(D))` | can claim from `D` onwards, forever |
| Brand | `BEFORE_ABSOLUTE_TIME(D)` | can reclaim only before `D` |

`[0, D)` ∪ `[D, ∞)` covers all of time, so no funds can ever be locked with nobody able to
claim them — the failure mode Stellar's docs warn about is removed by design.

- **Deposit** is one transaction with three `createClaimableBalance` operations → atomic: all
  three milestones exist or none do. Memo: `SEAL:<dealId>`.
- **Claim** is one `claimClaimableBalance` per milestone. For the delivery milestone the memo
  is a `MEMO_HASH` = SHA-256 of the delivered file. Other milestones use `INV:<dealId>`.
- **Reclaim (cancel)** is the brand claiming its own before-`D` predicate, memo `CANCEL:<dealId>`.

The deal document itself (title, amounts, unlock times, balance IDs) travels in the URL fragment
and in localStorage — never on a server. The ledger is the source of truth; anyone can re-derive
state from the balance IDs or the deposit transaction.

## Cost

| Item | Testnet | Note |
| --- | --- | --- |
| Transaction fee | 0.01 XLM cap per operation (measured p50 far below) | ~0 in fiat |
| Claimable balance reserve | 1 XLM per balance (0.5 XLM × 2 claimants) | returned when claimed/reclaimed |
| App hosting | 0 | GitHub Pages, static files |
| API keys, servers, DB | 0 | none used |

## What is real / what is not

Real: key generation, funding, deal creation, the atomic three-milestone deposit, claims,
reclaims, delivery-hash memos, ledger reads, the verifier and the CLI verifier — all against
**Stellar testnet**.

Not included (honest limits, also printed in the app footer):
- Delivery memo content is **not enforced by the network**; the app refuses a delivery claim
  without a file, and any third party re-hashes the file against the memo. Time is enforced by
  the ledger, content by the app and the public record.
- No quality dispute resolution (a moderator predicate variant is described in `docs/PROTOCOL.md`).
- No wallet integration (Freighter/Varial); demo keys live in localStorage, testnet only.
- No stablecoin/anchor rail: v1 is native XLM on testnet.
- Mainnet deployment and real money are out of scope for this hackathon build.

## Repository layout

```
sealed/
├─ index.html              brand / creator app (one page, no build)
├─ verify.html             file → SHA-256 → on-chain memo verifier
├─ tests/index.html        browser test runner (51 assertions, 0 dependencies)
├─ app/core/network.js     Horizon endpoints, submit, error mapping
├─ app/core/predicates.js  before/after predicates, time conversion
├─ app/core/deal.js        deal model, atomic deposit, claim/reclaim, link encoding
├─ app/core/ledger.js      claimable balance state reader
├─ app/core/hash.js        SHA-256 of a file (crypto.subtle)
├─ app/ui/app.js           UI controller
├─ app/vendor/stellar-sdk.min.js  @stellar/stellar-sdk 17.4.0 UMD, vendored (Apache-2.0)
├─ scripts/verify.py       independent CLI verifier (stdlib only)
├─ docs/PROTOCOL.md        predicate table, transaction flow, cost, limits
├─ docs/EVIDENCE.md        real testnet transaction hashes
└─ docs/DEMO.md            2-minute demo script
```

License: MIT. Vendored SDK: Apache-2.0 (@stellar/stellar-sdk 17.4.0).

## 한국어 요약

**씰드 — 납품하면 결제되는 계약.** 브랜드가 촬영·납품 대금을 마일스톤 3개로 나눠 계약 시점에
Stellar 원장에 원자적으로 예치하고(한 트랜잭션), 해제 시각이 되면 크리에이터가 바로 수령합니다.
납품 파일의 SHA-256이 입금 트랜잭션 메모에 실려 **납품 증빙과 입금 영수증이 같은 트랜잭션**이
됩니다. 스마트컨트랙트·서버·보관자가 없고, 페이지가 사라져도 원장에서 수령·회수가 가능합니다.
테스트넷 전용 데모이며 실행은 `python3 -m http.server 8080` 한 줄이면 됩니다.
