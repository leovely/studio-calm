#!/usr/bin/env python3
"""Point this site's peer links at the base URL it is deployed under.

A peer network URL is "<site base>/<network name>", so links.json and the
manifest's linking.imports must carry the deployed base. Use this when the site
moves (a different repository, a custom domain, a preview folder):

    python3 tools/set_base.py https://leovely.github.io/agentic-quote-hub
    python3 tools/set_base.py --show
"""

import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
TARGETS = ["agent-manifest.json", "links.json", "README.md"]
PATTERN = re.compile(r"https://leovely\.github\.io/[A-Za-z0-9._/-]*?quote-hub(?=/)")
DEFAULT = "https://leovely.github.io/agentic-quote-hub"


def current_base() -> str:
    text = (ROOT / "links.json").read_text(encoding="utf-8")
    match = PATTERN.search(text)
    return match.group(0) if match else DEFAULT


def main() -> int:
    if len(sys.argv) != 2:
        print(__doc__)
        print(f"current base: {current_base()}")
        return 2
    if sys.argv[1] == "--show":
        print(current_base())
        return 0
    new_base = sys.argv[1].rstrip("/")
    old = current_base()
    if old == new_base:
        print(f"already {new_base}")
        return 0
    changed = []
    for rel in TARGETS:
        path = ROOT / rel
        text = path.read_text(encoding="utf-8")
        updated = text.replace(old, new_base)
        if updated != text:
            path.write_text(updated, encoding="utf-8")
            changed.append(rel)
        # also catch a stale base in a hand-edited file
        stale = PATTERN.sub(new_base, updated)
        if stale != updated:
            path.write_text(stale, encoding="utf-8")
            if rel not in changed:
                changed.append(rel)
    print(f"{old} -> {new_base}")
    print("updated:", ", ".join(changed) or "nothing")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
