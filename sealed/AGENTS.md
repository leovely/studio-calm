# AGENTS

Working notes for anyone (human or agent) picking this repository up.

## Run it

```bash
cd sealed
python3 -m http.server 8080   # no npm, no build, no dependencies
# open http://localhost:8080  (or the live GitHub Pages URL)
```

Testnet only. Fund wallets with the in-app **Friendbot 충전** button (free).

## Facts that save time

- The vendored SDK is `@stellar/stellar-sdk` 17.4.0 UMD at `app/vendor/stellar-sdk.min.js`.
  `window.StellarSdk` is the only global. Do not add a bundler: there is no Node in the
  environment this was built in.
- Claim predicates in 17.x are **XDR factories**, not the old `StellarSdk.ClaimPredicate` class:
  `xdr.ClaimPredicate.claimPredicateBeforeAbsoluteTime(BigInt(ts))`,
  `xdr.ClaimPredicate.claimPredicateNot(inner)`. The predicate object exposes its arm name at
  `.type` (a string) and its payload as a property (`.absBefore`, `.notPredicate`).
- `Memo.text` is limited to 28 bytes — deal IDs are `SEAL` + 4 base32 chars on purpose.
- Horizon does not tell you which transaction created a claimable balance. After a deposit we
  resolve balance IDs by matching records that were last modified in the deposit's ledger, by
  amount **and** by the creator claimant's `abs_before` (see `resolveCreatedBalances` in
  `app/core/deal.js`).
- A claimable balance eats 1 XLM of reserve per 2-claimant entry; a 3-milestone deal locks 3 XLM.

## Conventions

- Korean UI text, English identifiers and docs' technical prose.
- All money math goes through `amount7()` (string based, no float rounding).
- Every new predicate helper needs an assertion in `tests/index.html` (the lock-free invariant
  test lives there: some party must always be able to claim).
- Errors are mapped to human sentences in `explainError()` (`app/core/network.js`) — add new
  result codes there instead of showing raw Horizon JSON.

## Before shipping a change

1. Open `tests/` and confirm `NN/NN PASS`.
2. Run one real testnet deal end to end (deposit → claim → reclaim) and append the hashes to
   `docs/EVIDENCE.md`.
3. Keep `README.md`'s "What is real / what is not" honest — judges score claims they can confirm,
   and unconfirmed claims count as not done.
