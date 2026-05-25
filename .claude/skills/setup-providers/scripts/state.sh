#!/usr/bin/env bash
# Atomic read/write helpers for .pareto/setup-state.json.
# SECURITY: refuses writes whose value looks like a secret (API key, JWT, password).
# Source this file or invoke functions via: bash scripts/state.sh <function> <args>
# Make executable: chmod +x scripts/state.sh

set -euo pipefail

PROJECT_ROOT="${PROJECT_ROOT:-$(git rev-parse --show-toplevel 2>/dev/null || pwd)}"
STATE_DIR="${PROJECT_ROOT}/.pareto"
STATE_FILE="${STATE_DIR}/setup-state.json"

state_init() {
  mkdir -p "$STATE_DIR"
  if [ -f "$STATE_FILE" ]; then
    return 0
  fi
  local now
  now="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  cat > "$STATE_FILE" <<EOF
{
  "version": "1",
  "started_at": "${now}",
  "providers": {
    "supabase": { "status": "pending", "project_ref": null, "url": null, "last_smoke_at": null },
    "vercel":   { "status": "pending", "project_id": null, "preview_url": null, "last_smoke_at": null },
    "resend":   { "status": "pending", "domain": null, "domain_verified_at": null, "last_smoke_at": null }
  }
}
EOF
  echo "[OK] Initialized ${STATE_FILE}"
}

state_read() {
  local key_path="$1"
  if [ ! -f "$STATE_FILE" ]; then
    echo "[ERROR] state file missing: $STATE_FILE" >&2
    return 1
  fi
  jq -r "${key_path} // \"null\"" "$STATE_FILE"
}

# state_write <jq_assignment> <value>
# Example: state_write '.providers.supabase.status' '"ready"'
# Value MUST be JSON-encoded by the caller (strings quoted, numbers raw, null literal).
state_write() {
  local key_path="$1"
  local value="$2"

  # SECURITY: refuse secrets. Patterns: JWT, sk-/pk-/rk- API keys, key/token/secret/passw substrings.
  if echo "$value" | grep -qiE '(eyJ[A-Za-z0-9_-]{10,}|"(sk|pk|rk)-[A-Za-z0-9]{10,}|_key|passw|\.token|\.secret)'; then
    echo "[REFUSED] state.sh refuses to write secrets. Use apps/web/.env.local instead." >&2
    echo "  key_path: $key_path" >&2
    echo "  hint:     state file is metadata-only. Store keys/tokens/passwords in .env.local." >&2
    return 1
  fi

  if [ ! -f "$STATE_FILE" ]; then
    state_init
  fi

  local tmp
  tmp="$(mktemp "${TMPDIR:-/tmp}/pareto-state.XXXXXX.json")"
  jq "${key_path} = ${value}" "$STATE_FILE" > "$tmp"
  mv "$tmp" "$STATE_FILE"
}

state_path() {
  echo "$STATE_FILE"
}

# CLI dispatcher when invoked directly (not sourced).
if [ "${BASH_SOURCE[0]}" = "${0}" ]; then
  cmd="${1:-}"
  shift || true
  case "$cmd" in
    init)   state_init "$@" ;;
    read)   state_read "$@" ;;
    write)  state_write "$@" ;;
    path)   state_path ;;
    "")     echo "usage: state.sh {init|read <jq_path>|write <jq_path> <json_value>|path}" >&2; exit 2 ;;
    *)      echo "[ERROR] unknown command: $cmd" >&2; exit 2 ;;
  esac
fi
