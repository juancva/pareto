#!/usr/bin/env bash
# Shared smoke-test helpers for /setup-providers and its sub-skills.
# All output is REDACTED: prints VAR_NAME: SET|MISSING, NEVER the value.
# Source this file or invoke functions via: bash scripts/smoke.sh <function> <args>
# Make executable: chmod +x scripts/smoke.sh

set -euo pipefail

PROJECT_ROOT="${PROJECT_ROOT:-$(git rev-parse --show-toplevel 2>/dev/null || pwd)}"
ENV_LOCAL_PATH="${ENV_LOCAL_PATH:-${PROJECT_ROOT}/apps/web/.env.local}"

# check_env_var <VAR_NAME>
# Prints "VAR_NAME: SET" or "VAR_NAME: MISSING". Never prints the value.
check_env_var() {
  local var_name="$1"
  if [ ! -f "$ENV_LOCAL_PATH" ]; then
    echo "${var_name}: MISSING (no .env.local at ${ENV_LOCAL_PATH})"
    return 1
  fi
  # Match lines like VAR=value, VAR="value", or `export VAR=value`; ignore commented/empty.
  if grep -qE "^[[:space:]]*(export[[:space:]]+)?${var_name}=.+$" "$ENV_LOCAL_PATH" 2>/dev/null; then
    # Confirm value is non-empty after the =.
    local raw
    raw="$(grep -E "^[[:space:]]*(export[[:space:]]+)?${var_name}=" "$ENV_LOCAL_PATH" | head -n1 | cut -d= -f2-)"
    raw="${raw%\"}"; raw="${raw#\"}"; raw="${raw%\'}"; raw="${raw#\'}"
    if [ -z "$raw" ]; then
      echo "${var_name}: MISSING (empty value)"
      return 1
    fi
    echo "${var_name}: SET"
    return 0
  fi
  echo "${var_name}: MISSING"
  return 1
}

# curl_endpoint <url> <expected_http_code>
# Prints "PASS (HTTP <code>)" or "FAIL (HTTP <code>)". No auth headers passed.
curl_endpoint() {
  local url="$1"
  local expected="$2"
  local actual
  actual="$(curl --max-time 30 --retry 2 --retry-delay 1 --retry-connrefused -s -o /dev/null -w "%{http_code}" "$url" || echo "000")"
  if [ "$actual" = "$expected" ]; then
    echo "PASS (HTTP ${actual})"
    return 0
  fi
  echo "FAIL (HTTP ${actual}, expected ${expected})"
  return 1
}

# parse_supabase_status
# Returns: local_running | local_stopped | error
parse_supabase_status() {
  if ! command -v supabase >/dev/null 2>&1; then
    echo "error"
    return 1
  fi
  if supabase status >/dev/null 2>&1; then
    echo "local_running"
    return 0
  fi
  # status exits non-zero when stack is stopped; distinguish from harder failure.
  if supabase --version >/dev/null 2>&1; then
    echo "local_stopped"
    return 0
  fi
  echo "error"
  return 1
}

# check_existing_config
# Detects pre-existing provider configuration to drive idempotency prompts.
# Prints one or more lines: supabase_external | vercel_linked | resend_configured
# Prints "none" if nothing detected. Always exits 0.
check_existing_config() {
  local found=0

  if [ -f "$ENV_LOCAL_PATH" ]; then
    local supa_url
    supa_url="$(grep -E '^NEXT_PUBLIC_SUPABASE_URL=' "$ENV_LOCAL_PATH" | head -n1 | cut -d= -f2- || true)"
    supa_url="${supa_url%\"}"; supa_url="${supa_url#\"}"
    if [ -n "$supa_url" ] && ! echo "$supa_url" | grep -qE '127\.0\.0\.1|localhost'; then
      echo "supabase_external"
      found=1
    fi
    if grep -qE '^RESEND_API_KEY=.+' "$ENV_LOCAL_PATH" 2>/dev/null; then
      echo "resend_configured"
      found=1
    fi
  fi

  if [ -d "${PROJECT_ROOT}/.vercel" ]; then
    echo "vercel_linked"
    found=1
  fi

  if [ "$found" -eq 0 ]; then
    echo "none"
  fi
  return 0
}

# log_redacted <message> <var_name>
# Logs the message + var status (SET/MISSING), never the value.
log_redacted() {
  local message="$1"
  local var_name="${2:-}"
  if [ -z "$var_name" ]; then
    echo "[INFO] ${message}"
    return 0
  fi
  local status
  if check_env_var "$var_name" >/dev/null 2>&1; then
    status="SET"
  else
    status="MISSING"
  fi
  echo "[INFO] ${message} | ${var_name}: ${status}"
}

# CLI dispatcher.
if [ "${BASH_SOURCE[0]}" = "${0}" ]; then
  cmd="${1:-}"
  shift || true
  case "$cmd" in
    check_env_var)         check_env_var "$@" ;;
    curl_endpoint)         curl_endpoint "$@" ;;
    parse_supabase_status) parse_supabase_status "$@" ;;
    check_existing_config) check_existing_config ;;
    log_redacted)          log_redacted "$@" ;;
    "")                    echo "usage: smoke.sh {check_env_var|curl_endpoint|parse_supabase_status|check_existing_config|log_redacted} [args]" >&2; exit 2 ;;
    *)                     echo "[ERROR] unknown command: $cmd" >&2; exit 2 ;;
  esac
fi
