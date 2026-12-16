#!/usr/bin/env python3
"""
스파르타 스튜디오 — 3시간마다 도는 하트비트.

하는 일:
  1) ntfy 토픽에 쌓인 최근 이벤트(상태 변경·할 일 체크·새 동료)를 모두 읽어
  2) office/seed.json 을 바탕으로 현재 상태를 다시 계산한 뒤
  3) "snapshot" 이벤트 한 건을 올린다.

왜 필요한가:
  ntfy 공개 서버의 메시지 보관은 12시간이다. 하트비트가 상태를 주기적으로
  다시 올려 주기 때문에, 오피스를 며칠 만에 열어도 마지막 상태가 살아 있다.
  (개인정보는 다루지 않는다 — 닉네임·작업 상태·할 일 체크만.)
"""
import json
import sys
import urllib.request

TOPIC = "sparta-studio-1b9e484b7095df08"
BASE = f"https://ntfy.sh/{TOPIC}"
UA = {"User-Agent": "sparta-office-heartbeat/1.0"}


def fetch_events():
    req = urllib.request.Request(
        f"{BASE}/json?poll=1&since=all", headers=UA
    )
    with urllib.request.urlopen(req, timeout=30) as r:
        raw = r.read().decode("utf-8")
    events = []
    for line in raw.splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            events.append(json.loads(line))
        except json.JSONDecodeError:
            continue
    return events


def publish(payload):
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(
        BASE, data=body, headers={**UA, "Content-Type": "text/plain; charset=utf-8"}
    )
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode("utf-8")


def main():
    with open("office/seed.json", encoding="utf-8") as f:
        seed = json.load(f)

    agents = {
        a["id"]: {"id": a["id"], "status": a.get("status", "working"), "task": a.get("task", "")}
        for a in seed.get("agents", [])
    }
    tasks = {t["id"]: bool(t.get("done")) for t in seed.get("tasks", [])}

    events = fetch_events()
    for ev in events:
        msg = ev.get("message")
        if not isinstance(msg, str):
            continue
        try:
            p = json.loads(msg)
        except json.JSONDecodeError:
            continue
        if not isinstance(p, dict):
            continue

        kind = p.get("t")
        if kind == "status":
            a = agents.get(p.get("id"))
            if a:
                if p.get("status"):
                    a["status"] = p["status"]
                if isinstance(p.get("task"), str):
                    a["task"] = p["task"][:300]
        elif kind == "task":
            if p.get("id") in tasks:
                tasks[p["id"]] = bool(p.get("done"))
        elif kind == "add-agent" and p.get("id"):
            agents[p["id"]] = {
                "id": p["id"],
                "status": p.get("status", "working"),
                "task": p.get("task", ""),
            }

    payload = {
        "t": "snapshot",
        "note": "heartbeat",
        "agents": list(agents.values()),
        "tasks": [{"id": k, "done": v} for k, v in tasks.items()],
    }
    print("events:", len(events), "agents:", len(agents))
    print(publish(payload))
    return 0


if __name__ == "__main__":
    sys.exit(main())
