#!/usr/bin/env python3
"""SEALED — independent verifier (standard library only).

Checks a Stellar testnet transaction and, optionally, that a delivery file's
SHA-256 is the transaction's memo hash.

    python3 scripts/verify.py --tx <transaction hash>
    python3 scripts/verify.py --tx <transaction hash> --file delivery.mp4
    python3 scripts/verify.py --balance <claimable balance id>

Exit code 0 when the check passes, 1 when it does not, 2 on usage/network error.
"""
from __future__ import annotations

import argparse
import base64
import hashlib
import json
import sys
import urllib.error
import urllib.request

HORIZON = "https://horizon-testnet.stellar.org"


def get_json(path: str) -> dict:
    req = urllib.request.Request(HORIZON + path, headers={"Accept": "application/json", "User-Agent": "sealed-verify/1.0"})
    with urllib.request.urlopen(req, timeout=20) as res:
        return json.loads(res.read().decode("utf-8"))


def verify_tx(tx_hash: str, file_path: str | None) -> int:
    try:
        tx = get_json(f"/transactions/{tx_hash}")
    except urllib.error.HTTPError as e:
        print(f"트랜잭션을 찾을 수 없습니다 ({e.code}): {tx_hash}")
        return 2

    print(f"transaction : {tx['hash']}")
    print(f"ledger      : {tx['ledger']}")
    print(f"successful  : {tx['successful']}")
    print(f"memo_type   : {tx.get('memo_type') or '(none)'}")
    print(f"memo        : {tx.get('memo') or '(none)'}")
    if tx.get("memo_type") == "hash" and tx.get("memo"):
        try:
            print(f"memo(hex)   : {base64.b64decode(tx['memo']).hex()}")
        except Exception:
            pass
    print(f"created_at  : {tx.get('created_at')}")

    ops = get_json(f"/transactions/{tx_hash}/operations")
    kinds = [op["type"] for op in ops.get("_embedded", {}).get("records", [])]
    print(f"operations  : {len(kinds)} -> {', '.join(kinds)}")

    if not file_path:
        return 0 if tx["successful"] else 1

    digest = hashlib.sha256()
    with open(file_path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            digest.update(chunk)
    local = digest.hexdigest()
    print(f"file        : {file_path}")
    print(f"sha256      : {local}")

    onchain = ''
    if tx.get("memo_type") == "hash" and tx.get("memo"):
        try:
            onchain = base64.b64decode(tx["memo"]).hex()
        except Exception:
            onchain = ""
    if onchain and onchain == local:
        print("VERDICT     : MATCH — 이 파일이 이 결제의 납품 증빙입니다.")
        return 0
    print("VERDICT     : NO MATCH — 파일 해시와 트랜잭션 메모가 다릅니다.")
    return 1


def verify_balance(balance_id: str) -> int:
    try:
        bal = get_json(f"/claimable_balances/{balance_id}")
    except urllib.error.HTTPError as e:
        print(f"Claimable Balance를 찾을 수 없습니다 ({e.code}) — 이미 수령·회수되었을 수 있습니다: {balance_id}")
        return 2
    print(json.dumps({
        "id": bal.get("id"),
        "amount": bal.get("amount"),
        "asset": bal.get("asset"),
        "sponsor": bal.get("sponsor"),
        "last_modified_ledger": bal.get("last_modified_ledger"),
        "claimants": bal.get("claimants"),
    }, ensure_ascii=False, indent=2))
    return 0


def main() -> int:
    ap = argparse.ArgumentParser(description="SEALED independent verifier (testnet)")
    ap.add_argument("--tx", help="transaction hash (64 hex chars)")
    ap.add_argument("--file", help="delivery file to hash and compare with the memo")
    ap.add_argument("--balance", help="claimable balance id (B...)")
    args = ap.parse_args()
    if args.balance:
        return verify_balance(args.balance)
    if not args.tx:
        ap.print_help()
        return 2
    return verify_tx(args.tx, args.file)


if __name__ == "__main__":
    sys.exit(main())
