#!/usr/bin/env python3
"""Freshness check: did the source docs change since the dashboard was generated?

This is the answer to the "stale photo trap": a static HTML lies the moment a
source doc changes. We embed a source-hash manifest inside the generated HTML
(as an HTML comment). This script recomputes the md5 of each source today and
diffs against the embedded manifest.

Exit code 0 = fresh (HTML matches current sources).
Exit code 1 = stale: at least one source changed OR was deleted. Lists which.
Exit code 2 = error: HTML file missing, or no embedded manifest to compare against.
"""
import argparse
import hashlib
import json
import os
import re
import sys


def find_root(start):
    """Walk up from the HTML file to the git toplevel (dir containing .git).

    The manifest keys are project-root-relative paths. Resolving them only against
    the caller's cwd makes the freshness check fail with false STALE when run from
    a subdir/worktree/CI. Anchoring to the git root containing the HTML makes the
    check cwd-independent.
    """
    d = os.path.dirname(os.path.abspath(start))
    while True:
        if os.path.isdir(os.path.join(d, ".git")):
            return d
        parent = os.path.dirname(d)
        if parent == d:
            return None
        d = parent


def md5(path, root):
    # Try the path as given (cwd-relative), then anchored to the project root.
    for candidate in (path, os.path.join(root, path) if root else None):
        if not candidate:
            continue
        try:
            with open(candidate, "rb") as f:
                return hashlib.md5(f.read()).hexdigest()
        except (FileNotFoundError, IsADirectoryError):
            continue
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--html", required=True, help="the generated dashboard HTML")
    args = ap.parse_args()

    try:
        with open(args.html, "r", encoding="utf-8") as f:
            html = f.read()
    except FileNotFoundError:
        print(f"STALE: {args.html} does not exist yet. Generate it first.")
        sys.exit(2)

    m = re.search(
        r'id="fcm-manifest"[^>]*>(.*?)</script>', html, re.DOTALL
    )
    if not m:
        print("ERROR: no fcm-manifest found in the HTML. Regenerate it.")
        sys.exit(2)
    embedded = json.loads(m.group(1))

    root = find_root(args.html)
    stale = []
    missing = []
    for path, old_hash in embedded.items():
        cur = md5(path, root)
        if cur is None:
            missing.append(path)
        elif cur != old_hash:
            stale.append(path)

    gen = re.search(r"<!--\s*GENERATED_AT:\s*(.+?)\s*-->", html)
    when = gen.group(1) if gen else "unknown"

    if not stale and not missing:
        print(f"FRESH: dashboard matches all {len(embedded)} sources (generated {when}).")
        sys.exit(0)

    print(f"STALE: dashboard generated {when} no longer matches its sources.")
    for p in stale:
        print(f"  changed: {p}")
    for p in missing:
        print(f"  missing: {p}")
    print("Run the skill again to regenerate.")
    sys.exit(1)


if __name__ == "__main__":
    main()
