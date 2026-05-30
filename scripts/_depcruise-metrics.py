#!/usr/bin/env python3
"""
Internal helper for depcruise-run.sh.
Reads a dependency-cruiser JSON output file and emits indirection metrics as JSON.

Usage (called by depcruise-run.sh):
  python3 _depcruise-metrics.py <mode> <target> <json-file>

Modes: entry | fan-in | full
"""

import sys
import json
import collections


def load(path: str) -> dict:
    with open(path) as f:
        return json.load(f)


def entry_metrics(target: str, data: dict) -> dict:
    mods = {m["source"]: m for m in data["modules"]}

    if target not in mods:
        return {
            "error": f"Module not found: {target}",
            "available_sample": list(mods.keys())[:5],
        }

    direct_deps = [d["resolved"] for d in mods[target].get("dependencies", [])]
    fan_out = len(direct_deps)

    # BFS to find max hop depth (longest reachable path from entry)
    visited: set = set()
    queue: collections.deque = collections.deque([(target, [target])])
    max_path = [target]

    while queue:
        node, path = queue.popleft()
        if node in visited:
            continue
        visited.add(node)
        if len(path) > len(max_path):
            max_path = path
        if node in mods:
            for dep in mods[node].get("dependencies", []):
                resolved = dep.get("resolved", "")
                if resolved and resolved not in visited:
                    queue.append((resolved, path + [resolved]))

    return {
        "module": target,
        "fan_out": fan_out,
        "max_hop_depth": len(max_path) - 1,
        "hop_path": max_path,
        "direct_deps": direct_deps,
    }


def fan_in_metrics(target: str, data: dict) -> dict:
    mods = data["modules"]

    importers = [
        m["source"]
        for m in mods
        if any(d.get("resolved") == target for d in m.get("dependencies", []))
    ]

    target_mod = next((m for m in mods if m["source"] == target), None)
    fan_out = len(target_mod.get("dependencies", [])) if target_mod else -1

    return {
        "module": target,
        "fan_in": len(importers),
        "fan_out": fan_out,
        "importers": importers,
    }


def full_metrics(data: dict) -> dict:
    mods = data["modules"]
    total = len(mods)
    circulars = [
        m["source"]
        for m in mods
        if any(d.get("circular") for d in m.get("dependencies", []))
    ]
    violations = data.get("summary", {}).get("violations", [])
    errors = [v for v in violations if v.get("rule", {}).get("severity") == "error"]
    warnings = [v for v in violations if v.get("rule", {}).get("severity") == "warn"]

    # Top 10 modules by fan-out
    by_fanout = sorted(mods, key=lambda m: len(m.get("dependencies", [])), reverse=True)[:10]

    # Modules with hop depth > 3 (indirection hotspots)
    deep_modules = []
    for m in mods:
        source = m["source"]
        deps = m.get("dependencies", [])
        mods_map = {x["source"]: x for x in mods}

        visited: set = set()
        queue: collections.deque = collections.deque([(source, 0)])
        max_depth = 0

        while queue:
            node, depth = queue.popleft()
            if node in visited:
                continue
            visited.add(node)
            max_depth = max(max_depth, depth)
            if node in mods_map:
                for dep in mods_map[node].get("dependencies", []):
                    resolved = dep.get("resolved", "")
                    if resolved and resolved not in visited:
                        queue.append((resolved, depth + 1))

        if max_depth > 3:
            deep_modules.append({"module": source, "max_hop_depth": max_depth})

    deep_modules.sort(key=lambda x: x["max_hop_depth"], reverse=True)

    return {
        "total_modules": total,
        "circular_count": len(circulars),
        "circular_modules": circulars,
        "error_count": len(errors),
        "warning_count": len(warnings),
        "modules_with_hop_depth_gt3": len(deep_modules),
        "deep_modules_sample": deep_modules[:10],
        "top_fan_out": [
            {"module": m["source"], "fan_out": len(m.get("dependencies", []))}
            for m in by_fanout
        ],
    }


if __name__ == "__main__":
    if len(sys.argv) < 4:
        print("Usage: _depcruise-metrics.py <mode> <target> <json-file>", file=sys.stderr)
        sys.exit(1)

    mode, target, json_file = sys.argv[1], sys.argv[2], sys.argv[3]
    data = load(json_file)

    if mode == "entry":
        result = entry_metrics(target, data)
    elif mode == "fan-in":
        result = fan_in_metrics(target, data)
    elif mode == "full":
        result = full_metrics(data)
    else:
        print(f"Unknown mode: {mode}", file=sys.stderr)
        sys.exit(1)

    print(json.dumps(result, indent=2))
