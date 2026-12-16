# SEALED — on-chain evidence (Stellar testnet)

Every hash below was produced by the live app at
https://leovely.github.io/studio-calm/sealed/ on 2026-12-16, signed by wallets generated in the
browser and funded by Friendbot. Nothing was mocked. Explorer links resolve on stellar.expert
(testnet) and the same data is readable from Horizon.

Accounts used for the run:

| Role | Address |
| --- | --- |
| Brand | `GADWNNDL3JNGFALMJQLCEKNL5Z3LYELF5GB7SE4PZBUTWZB5FIRBPQDN` |
| Creator | `GDZEE3RD5JUYHVYIRF6AR5KDTCYPUMHHLLNSQ53C5FFBNYM4GBUE7Z3R` |

## Deal 1 — `SEALKXJS` · 100 XLM (25 계약금 / 35 촬영 / 40 납품) — fully settled

| Step | Transaction | Ledger | Memo | Explorer |
| --- | --- | --- | --- | --- |
| ① Deposit — **3 × `createClaimableBalance` in ONE transaction** | `cf8a29b25276842ac2e990b492f0a54eb2820f3a9dd07c07f043d0f41fe3cd97` | 6273164 | text `SEAL:SEALKXJS` | https://stellar.expert/explorer/testnet/tx/cf8a29b25276842ac2e990b492f0a54eb2820f3a9dd07c07f043d0f41fe3cd97 |
| ② Claim 계약금 (creator) | `91800cbaa0efa6bab95a4c668d36d634ba9f6f2adf7b09d0c63359d39404b1ac` | 6273258 | text `INV:SEALKXJS` | https://stellar.expert/explorer/testnet/tx/91800cbaa0efa6bab95a4c668d36d634ba9f6f2adf7b09d0c63359d39404b1ac |
| ② Claim 납품 (creator, **delivery hash in the memo**) | `46646a9cbe9e35bc145ad02465edfe7f46c69d0fcbd2fc56db4726420ba6b09a` | 6273293 | **hash** `IkVNJyN1MGW9oAEjBEl8nlSfRJXEhUVniFD+i7OoEXw=` (= hex `22454d2723753065bda0012304497c9e549f4495c48545678850fe8bb3a8117c`) | https://stellar.expert/explorer/testnet/tx/46646a9cbe9e35bc145ad02465edfe7f46c69d0fcbd2fc56db4726420ba6b09a |
| ② Claim 촬영 (creator) | `a5733c322d2723a6f0b9bd4fbf4ac5e9b96eb311428d898eba24b4b1770675e6` | 6273301 | text `INV:SEALKXJS` | https://stellar.expert/explorer/testnet/tx/a5733c322d2723a6f0b9bd4fbf4ac5e9b96eb311428d898eba24b4b1770675e6 |

Claimable balances created by the deposit transaction (all three in ledger 6273164):

| Milestone | Amount | Balance ID | Creator predicate | Brand predicate |
| --- | --- | --- | --- | --- |
| 계약금 | 25 XLM | `00000000fb32ea79ca6e6962a9d99fb02a896706df97d76cf52b3f167455cc84d7cdc591` | `not(before:1797389400)` | `before:1797389400` |
| 촬영 | 35 XLM | `000000009a2790707c229de5de09b59dd8e9233006770266dde5f2a34ba54b259e8d4ab2` | `not(before:1797389580)` | `before:1797389580` |
| 납품 | 40 XLM | `00000000f0ab02d12fb714c7ee3efde0115f3d963c11964fe18e4bdaab76b68c7cda2dfd` | `not(before:1797389640)` | `before:1797389640` |

## Deal 2 — `SEAL7ORB` · 100 XLM — reclaim path proven

| Step | Transaction | Ledger | Memo | Explorer |
| --- | --- | --- | --- | --- |
| ① Deposit (3 ops, atomic) | `dcb0c8d5e84927d8c051c52bec7ec6f683d3eb63a2bf9c4ac9c481729300d946` | 6273306 | text `SEAL:SEAL7ORB` | https://stellar.expert/explorer/testnet/tx/dcb0c8d5e84927d8c051c52bec7ec6f683d3eb63a2bf9c4ac9c481729300d946 |
| ③ Reclaim 촬영 by the brand **before its unlock time** | `e764f5a52994ef7ceee67908738012576c91d7ef05012939a0c4088a93abc7bf` | 6273310 | text `CANCEL:SEAL7ORB` | https://stellar.expert/explorer/testnet/tx/e764f5a52994ef7ceee67908738012576c91d7ef05012939a0c4088a93abc7bf |

Deal 2's 계약금 (25 XLM) and 납품 (40 XLM) balances are still on the ledger and claimable by the
creator at any time — they are the live "money is never stranded" example:

- `0000000053b384d24d90c10a…` 25 XLM · `00000000b3ca70d20e831001…` 40 XLM (Bank: `GET /claimable_balances?claimant=GDZEE3RD…`)

## Measured cost

| Item | Measured |
| --- | --- |
| Deposit transaction (3 operations) | **fee_charged 300 stroops** (0.00003 XLM), max_fee 300,000 |
| Claim / reclaim (1 operation) | **fee_charged 100 stroops** (0.00001 XLM) |
| Claimable balance reserve | 1 XLM per balance (0.5 XLM × 2 claimants) → **3 XLM per 3-milestone deal**, returned on claim or reclaim |
| Brand account after both deals | 9,834.99993 XLM (started 10,000; 100 escrowed and claimed, 100 escrowed, 35 reclaimed, 65 still locked in deal 2) |
| Creator account | 10,099.99997 XLM (started 10,000; 100 claimed from deal 1) |

## Independent verification of the delivery proof

```
$ python3 scripts/verify.py --tx 46646a9cbe9e35bc145ad02465edfe7f46c69d0fcbd2fc56db4726420ba6b09a \
                            --file docs/delivery-sample.txt
transaction : 46646a9cbe9e35bc145ad02465edfe7f46c69d0fcbd2fc56db4726420ba6b09a
ledger      : 6273293
successful  : True
memo_type   : hash
memo        : IkVNJyN1MGW9oAEjBEl8nlSfRJXEhUVniFD+i7OoEXw=
memo(hex)   : 22454d2723753065bda0012304497c9e549f4495c48545678850fe8bb3a8117c
operations  : 1 -> claim_claimable_balance
sha256      : 22454d2723753065bda0012304497c9e549f4495c48545678850fe8bb3a8117c
VERDICT     : MATCH — 이 파일이 이 결제의 납품 증빙입니다.
```

The same command with a different file returns `NO MATCH` and exit code 1.

Browser verifier: https://leovely.github.io/studio-calm/sealed/verify.html — paste the hash, drop
the same file, get `일치`.

## Test runner

https://leovely.github.io/studio-calm/sealed/tests/ — 51 assertions (amounts, memo size, link
encoding, predicate shape, the no-permanent-lock invariant, state derivation, SHA-256 vectors,
Horizon predicate parsing). Expected result: **51/51 PASS**.
