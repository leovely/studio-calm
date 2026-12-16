# SEALED — demo script (2 minutes, English subtitles recommended)

Record at 1280×720 or larger. Everything below works on testnet with free XLM.

| Time | Screen | What is said / shown |
| --- | --- | --- |
| 0:00–0:12 | App header | "Brand deals are paid after delivery — sometimes never. SEALED locks the money before the shoot, releases it by time, and puts the delivery file's hash inside the payment itself." |
| 0:12–0:25 | Wallet cards | Brand and creator wallets, funded by Friendbot. "No server, no platform account. The money never sits with us — it sits on the Stellar ledger." |
| 0:25–0:45 | Deal form | Fill three milestones: 25 / 35 / 40 XLM with unlock times. "Three milestones, one atomic transaction — either all three exist or none do." Press **예치하고 딜 링크 만들기**. Show the tx hash link (stellar.expert). |
| 0:45–0:58 | Deal table | "Deposit is unlocked: the creator can claim now. The shoot is still locked: only the brand can take it back. Delivery is locked until the deadline." |
| 0:58–1:12 | Claim 계약금 | Press **수령** as the creator. Show the new tx hash and the balance moving. |
| 1:12–1:28 | Reclaim 촬영 | Switch to the brand wallet view, press **회수(취소)** on a milestone that has not unlocked yet. "Before the milestone starts, the brand can still cancel — the ledger enforces the window, nobody arbitrates it." |
| 1:28–1:50 | Delivery | Choose the delivered file (the app shows its SHA-256), press **수령** on 납품. Open the tx: memo type `hash`, memo = the same SHA-256. "Proof of delivery and the payment receipt are the same transaction." |
| 1:50–2:05 | verify.html | Paste the tx hash, drop the same file → "MATCH". Then drop a different file → "NO MATCH". "Anyone — the brand, an accountant, a court — can re-check it without us, with the browser or one python script." |
| 2:05–2:15 | Footer / PROTOCOL | "Time is enforced by the ledger, content by the app plus public verification. That limit is written in the product, not hidden. Non-custodial, no smart contract, MIT licensed." |

Notes for recording:

- Use `docs/delivery-sample.txt` (or any file) for the delivery step; keep the same file for the verifier step.
- Keep the two browser windows (app / verifier) side by side where possible.
- The tx hashes shown in the video should be copied into `docs/EVIDENCE.md` right after recording.
- Do not show private keys anywhere: the app never prints them.
