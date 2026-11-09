#!/usr/bin/env python3
"""Extract the deterministic core of the feature-coverage dashboard model.

Parses the two CLEAN markdown tables that drive the dashboard:
  - test-coverage-matrix.md  -> "### User Flows (E2E)" -> "#### Summary" table
  - app-snapshot.md          -> "## Route Map" table
Plus a source-hash manifest (md5 of each source file) for the freshness check,
and a Known Bugs count.

Outputs a partial model.json (flows + routes + stats + manifest). The caller
(SKILL.md) appends the prose-y `health` and `meta.intro` afterwards, then feeds
the completed model to render-dashboard.py.

Why a script and not the LLM: these tables change run-to-run (a flow flips to
tested, a route is added). Deterministic parsing means same input -> same output,
no drift. Columns are keyed by HEADER not position, so a reordered table still
parses (gotcha G1).
"""
import argparse
import hashlib
import json
import re
import sys


def md5(path):
    with open(path, "rb") as f:
        return hashlib.md5(f.read()).hexdigest()


def read(path):
    with open(path, "r", encoding="utf-8") as f:
        return f.read()


def split_row(line):
    # "| a | b | c |" -> ["a","b","c"]  (drop the empty edges)
    parts = [c.strip() for c in line.strip().strip("|").split("|")]
    return parts


def parse_pipe_table(block):
    """Return list[dict] keyed by header. block = lines of a markdown table."""
    rows = [l for l in block if l.strip().startswith("|")]
    if len(rows) < 2:
        return []
    header = [h.lower() for h in split_row(rows[0])]
    out = []
    for line in rows[1:]:
        cells = split_row(line)
        if set("".join(cells)) <= set("-: "):  # separator row ---|---
            continue
        if len(cells) != len(header):
            continue
        out.append(dict(zip(header, cells)))
    return out


def section_lines(text, start_re, stop_res):
    """Lines between a heading matching start_re and the next heading in stop_res."""
    lines = text.splitlines()
    start = None
    for i, l in enumerate(lines):
        if re.search(start_re, l):
            start = i + 1
            break
    if start is None:
        return []
    out = []
    for l in lines[start:]:
        if any(re.match(r, l) for r in stop_res):
            break
        out.append(l)
    return out


STATUS_MAP = {
    "tested": "tested",
    "partial": "partial",
    "not-tested": "nottested",
    "not tested": "nottested",
    "broken": "nottested",
}


def norm_status(s):
    return STATUS_MAP.get(s.strip().lower(), "nottested")


def extract_flows(matrix_text):
    # Find the Summary table under "### User Flows (E2E)".
    block = section_lines(
        matrix_text,
        r"^####\s+Summary",
        [r"^####\s+(?!Summary)", r"^###\s", r"^##\s"],
    )
    rows = parse_pipe_table(block)
    flows = []
    for r in rows:
        name = r.get("flow", "").strip()
        if not name:
            continue
        flows.append(
            {
                "n": name,
                "cat": r.get("category", "").strip() or "Otros",
                "pri": r.get("priority", "").strip().upper() or "P2",
                "st": norm_status(r.get("status", "")),
            }
        )
    return flows


def extract_routes(snapshot_text):
    block = section_lines(snapshot_text, r"^##\s+Route Map", [r"^##\s+(?!Route Map)"])
    rows = parse_pipe_table(block)
    groups = {"Publicas (sin login)": [], "Con login": [], "Solo admin": []}
    for r in rows:
        route = r.get("route", "").strip().strip("`")
        access = r.get("access", "").strip().lower()
        desc = r.get("description", "").strip()
        # keep the description short: first sentence only
        desc = re.split(r"(?<=[.;])\s", desc)[0][:140]
        if not route:
            continue
        if "admin" in access:
            groups["Solo admin"].append([route, desc])
        elif "public" in access or "publico" in access:
            groups["Publicas (sin login)"].append([route, desc])
        else:
            groups["Con login"].append([route, desc])
    return {k: v for k, v in groups.items() if v}


def count_known_bugs(snapshot_text):
    block = section_lines(snapshot_text, r"^###\s+Known Bugs", [r"^###\s", r"^##\s"])
    text = "\n".join(block).lower()
    if "no known bugs" in text or "_no known bugs_" in text:
        return 0
    rows = parse_pipe_table(block)
    # rows after header that have a non-empty first cell (an ID)
    return sum(1 for r in rows if list(r.values()) and list(r.values())[0].strip())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--matrix", required=True)
    ap.add_argument("--snapshot", required=True)
    ap.add_argument("--context", required=True, help="GLOSSARY.md path (for manifest)")
    ap.add_argument("--out", default="-")
    args = ap.parse_args()

    matrix_text = read(args.matrix)
    snapshot_text = read(args.snapshot)

    flows = extract_flows(matrix_text)
    if not flows:
        sys.stderr.write(
            "ERROR: no flows parsed. Check the '#### Summary' table under "
            "'### User Flows (E2E)' in the matrix file.\n"
        )
        sys.exit(2)

    routes = extract_routes(snapshot_text)
    total = len(flows)
    tested = sum(1 for f in flows if f["st"] == "tested")
    partial = sum(1 for f in flows if f["st"] == "partial")
    nottested = sum(1 for f in flows if f["st"] == "nottested")
    stats = {
        "total": total,
        "tested": tested,
        "partial": partial,
        "nottested": nottested,
        "gaps": partial + nottested,
        # int(x + 0.5), not round(): Python's banker's rounding turns 12.5 into 12,
        # under-reporting coverage at exact halves on a tool whose job is honest numbers.
        "coverage_pct": int(100 * tested / total + 0.5) if total else 0,
        "bugs_known": count_known_bugs(snapshot_text),
    }
    # category order: by first appearance in the matrix
    cats = []
    for f in flows:
        if f["cat"] not in cats:
            cats.append(f["cat"])

    manifest = {
        args.matrix: md5(args.matrix),
        args.snapshot: md5(args.snapshot),
        args.context: md5(args.context),
    }

    model = {
        "flows": flows,
        "cats": cats,
        "routes": routes,
        "stats": stats,
        "source_manifest": manifest,
    }
    out = json.dumps(model, indent=2, ensure_ascii=False)
    if args.out == "-":
        print(out)
    else:
        with open(args.out, "w", encoding="utf-8") as f:
            f.write(out)
        sys.stderr.write(f"wrote {args.out}: {total} flows, {len(routes)} route groups\n")


if __name__ == "__main__":
    main()
