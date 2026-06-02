#!/usr/bin/env bash
# depcruise-run.sh — clarity-census indirection measurement wrapper
#
# Usage:
#   ./scripts/depcruise-run.sh --entry <file>   # fan-out + hop-depth for one entry module
#   ./scripts/depcruise-run.sh --fan-in <file>  # fan-in for a target module (full cruise)
#   ./scripts/depcruise-run.sh --full           # full cruise over apps/web + packages
#
# JSON output fields:
#   module          : analyzed module path
#   fan_out         : direct dependencies count from this module
#   fan_in          : importers count (only in --fan-in mode)
#   max_hop_depth   : longest file-hop chain reachable from this module
#   hop_path        : ordered list of files in the deepest path
#
# Parse guide (machine-readable):
#   fan_out       = .fan_out
#   fan_in        = .fan_in
#   max_hop_depth = .max_hop_depth
#
# Called by /clarity-census skill Phase 2 (indirection metrics).

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
DEPCRUISE="$REPO_ROOT/node_modules/.bin/depcruise"
CONFIG="$REPO_ROOT/.dependency-cruiser.cjs"
METRICS_PY="$SCRIPT_DIR/_depcruise-metrics.py"

if [[ ! -x "$DEPCRUISE" ]]; then
  echo '{"error":"depcruise not found; run: pnpm add -Dw dependency-cruiser"}' >&2
  exit 1
fi

mode=""
entry_file=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --entry)   mode="entry"; entry_file="$2"; shift 2 ;;
    --fan-in)  mode="fan-in"; entry_file="$2"; shift 2 ;;
    --full)    mode="full"; shift ;;
    *) echo "Unknown option: $1" >&2; exit 1 ;;
  esac
done

if [[ -z "$mode" ]]; then
  echo "Usage: $0 --entry <file> | --fan-in <file> | --full" >&2
  exit 1
fi

cd "$REPO_ROOT"

TMPJSON="$(mktemp /tmp/depcruise-XXXXXX.json)"
trap 'rm -f "$TMPJSON"' EXIT

# ---------------------------------------------------------------------------
# --entry: fan-out + BFS hop depth for a single file
# ---------------------------------------------------------------------------
if [[ "$mode" == "entry" ]]; then
  "$DEPCRUISE" --config "$CONFIG" --output-type json "$entry_file" >"$TMPJSON" 2>/dev/null
  python3 "$METRICS_PY" entry "$entry_file" "$TMPJSON"
fi

# ---------------------------------------------------------------------------
# --fan-in: how many modules import the target (requires full cruise)
# ---------------------------------------------------------------------------
if [[ "$mode" == "fan-in" ]]; then
  echo "[depcruise-run] Running full cruise for fan-in analysis ..." >&2
  "$DEPCRUISE" --config "$CONFIG" --output-type json apps/web packages >"$TMPJSON" 2>/dev/null
  python3 "$METRICS_PY" fan-in "$entry_file" "$TMPJSON"
fi

# ---------------------------------------------------------------------------
# --full: cruise all of apps/web + packages, print summary
# ---------------------------------------------------------------------------
if [[ "$mode" == "full" ]]; then
  echo "[depcruise-run] Cruising apps/web + packages ..." >&2
  "$DEPCRUISE" --config "$CONFIG" --output-type json apps/web packages >"$TMPJSON" 2>/dev/null
  python3 "$METRICS_PY" full "" "$TMPJSON"
fi
