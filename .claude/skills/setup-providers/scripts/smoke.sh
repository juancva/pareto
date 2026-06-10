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

# ── Email smoke (email-activation v5) ────────────────────────────────────────
# local:   real signup -> GoTrue sends the branded confirmation email -> assert
#          the baked brand string lands in Mailpit. Proves templates + transport.
# staging: send a branded test via the Resend CLI to its always-delivered sink,
#          read it back, assert brand. Proves the remote transport (CLI-first per
#          tool-cli-first-policy.md). Sends real mail, so it is OPT-IN (arg=staging).
SUPABASE_API_URL="${SUPABASE_API_URL:-http://127.0.0.1:54321}"
MAILPIT_URL="${MAILPIT_URL:-http://127.0.0.1:54324}"

# read_app_name -> configured app_name (brand assertion target), or "App" fallback.
# Reads via PostgREST (get_public_app_settings is granted to anon) rather than a
# psql client: the local DB runs in Docker and psql is often not on the host PATH.
read_app_name() {
  local key name
  key="$(local_publishable_key)"
  [ -z "$key" ] && { echo "App"; return; }
  name="$(curl -s --max-time 5 -X POST \
    -H "apikey: ${key}" -H "Authorization: Bearer ${key}" -H "Content-Type: application/json" \
    "${SUPABASE_API_URL}/rest/v1/rpc/get_public_app_settings" -d '{}' \
    | jq -r '[.[] | select(.key=="app_name") | .value][0] // empty' 2>/dev/null | head -n1)"
  [ -n "$name" ] && echo "$name" || echo "App"
}

# local_publishable_key -> local anon/publishable key, used ONLY as a request
# header (never printed). Prefers .env.local; falls back to `supabase status`.
local_publishable_key() {
  local key=""
  if [ -f "$ENV_LOCAL_PATH" ]; then
    key="$(grep -E '^[[:space:]]*(export[[:space:]]+)?NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=' "$ENV_LOCAL_PATH" | head -n1 | cut -d= -f2- || true)"
    key="${key%\"}"; key="${key#\"}"; key="${key%\'}"; key="${key#\'}"
  fi
  if [ -z "$key" ] && command -v supabase >/dev/null 2>&1; then
    key="$(supabase status -o json 2>/dev/null | jq -r '.ANON_KEY // empty' 2>/dev/null || true)"
  fi
  echo "$key"
}

# smoke_email_local
smoke_email_local() {
  echo "[smoke_email] mode=local (Mailpit ${MAILPIT_URL})"

  if [ "$(parse_supabase_status 2>/dev/null || echo error)" != "local_running" ]; then
    echo "[smoke_email] FAIL: local Supabase stack not running. Run 'pnpm dev:start' first."
    return 1
  fi
  if ! curl -sf --max-time 5 "${MAILPIT_URL}/api/v1/messages" >/dev/null 2>&1; then
    echo "[smoke_email] FAIL: Mailpit not reachable at ${MAILPIT_URL}."
    return 1
  fi

  local app_name key test_email
  app_name="$(read_app_name)"
  key="$(local_publishable_key)"
  if [ -z "$key" ]; then
    echo "[smoke_email] FAIL: no publishable key (.env.local NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY or 'supabase status')."
    return 1
  fi
  test_email="smoke-$(date +%s)-${RANDOM}@example.com"

  # Trigger a signup -> GoTrue sends the branded confirmation email to Mailpit.
  local http
  http="$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 \
    -X POST "${SUPABASE_API_URL}/auth/v1/signup" \
    -H "apikey: ${key}" -H 'Content-Type: application/json' \
    -d "{\"email\":\"${test_email}\",\"password\":\"Smoke-Test-123!\"}" || echo 000)"
  if [ "$http" != "200" ]; then
    echo "[smoke_email] FAIL: signup returned HTTP ${http} (expected 200)."
    return 1
  fi

  # Poll Mailpit for the confirmation email (max ~15s).
  local i msg_id=""
  for i in $(seq 1 15); do
    msg_id="$(curl -s --max-time 5 "${MAILPIT_URL}/api/v1/search?query=to:${test_email}" \
      | jq -r '.messages[0].ID // empty' 2>/dev/null || true)"
    [ -n "$msg_id" ] && break
    sleep 1
  done
  if [ -z "$msg_id" ]; then
    echo "[smoke_email] FAIL: no confirmation email captured for the test address within 15s."
    return 1
  fi

  # Assert the baked brand string is present in the rendered email.
  local body
  body="$(curl -s --max-time 5 "${MAILPIT_URL}/api/v1/message/${msg_id}" | jq -r '.HTML // .Text // empty' 2>/dev/null || true)"
  if echo "$body" | grep -qF "$app_name"; then
    echo "[smoke_email] PASS: confirmation email captured, brand '${app_name}' present."
    return 0
  fi
  echo "[smoke_email] FAIL: email captured but brand '${app_name}' NOT found. Run build-auth-templates.sh to bake templates."
  return 1
}

# smoke_email_staging
smoke_email_staging() {
  echo "[smoke_email] mode=staging (Resend CLI -> delivered@resend.dev)"

  if ! command -v resend >/dev/null 2>&1; then
    echo "[smoke_email] FAIL: resend CLI not installed (brew install resend/cli/resend)."
    return 1
  fi
  if [ -z "${RESEND_API_KEY:-}" ]; then
    echo "[smoke_email] FAIL: RESEND_API_KEY not exported in this shell (CLI auth; never printed)."
    return 1
  fi
  local app_name from_email
  app_name="$(read_app_name)"
  from_email="${RESEND_FROM_EMAIL:-}"
  if [ -z "$from_email" ]; then
    echo "[smoke_email] FAIL: RESEND_FROM_EMAIL not set (noreply@<verified-domain>)."
    return 1
  fi

  # Send a branded test to Resend's always-delivered sink, then read it back.
  local send_out email_id
  send_out="$(resend emails send \
    --from "$from_email" \
    --to "delivered@resend.dev" \
    --subject "Welcome to ${app_name}" \
    --html "<p>Welcome to ${app_name}</p>" 2>&1 || true)"
  email_id="$(echo "$send_out" | grep -oE '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}' | head -n1)"
  if [ -z "$email_id" ]; then
    echo "[smoke_email] FAIL: 'resend emails send' returned no email id. Run it manually to inspect (output suppressed: may carry the key)."
    return 1
  fi

  local get_out
  get_out="$(resend emails get "$email_id" 2>&1 || true)"
  if echo "$get_out" | grep -qi "Welcome to ${app_name}" && ! echo "$get_out" | grep -qiE '"?(last_event|status)"?[: ]+"?failed'; then
    echo "[smoke_email] PASS: Resend transport OK, brand '${app_name}' in delivered test."
    return 0
  fi
  echo "[smoke_email] FAIL: 'resend emails get ${email_id}' did not confirm brand/delivery."
  return 1
}

# smoke_email [local|staging]   (default: local)
smoke_email() {
  local mode="${1:-local}"
  case "$mode" in
    local)   smoke_email_local ;;
    staging) smoke_email_staging ;;
    *)       echo "[smoke_email] usage: smoke_email [local|staging]" >&2; return 2 ;;
  esac
}

# ── app_role JWT claim smoke (ADR-0129) ──────────────────────────────────────
# Logs in and asserts the JWT carries the app_role claim injected by
# public.custom_access_token_hook. The claim is an OPTIMIZATION (ADR-0129):
# when it is missing the app still works but edge role-gating and instant
# role-aware redirect silently degrade to DB round-trips — so this check
# FAILS LOUDLY instead of letting the degradation pass unnoticed.
# Defaults target the LOCAL stack with seed credentials; override all three
# vars to verify a remote project (use a real account there, never seed creds).
SMOKE_CLAIM_EMAIL="${SMOKE_CLAIM_EMAIL:-bulk-00001@example.com}"
SMOKE_CLAIM_PASSWORD="${SMOKE_CLAIM_PASSWORD:-Password123!}"

# jwt_payload_json <jwt>
# Prints the decoded payload (second segment, base64url) as JSON. Internal:
# callers must never echo the token itself.
jwt_payload_json() {
  local seg pad
  seg="$(printf '%s' "$1" | cut -d. -f2 | tr '_-' '/+')"
  pad=$(( (4 - ${#seg} % 4) % 4 ))
  if [ "$pad" -gt 0 ]; then
    seg="${seg}$(printf '=%.0s' $(seq 1 "$pad"))"
  fi
  printf '%s' "$seg" | base64 -d 2>/dev/null || true
}

# smoke_app_role_claim
smoke_app_role_claim() {
  local api_url="${SUPABASE_API_URL%/}"
  echo "[smoke_app_role_claim] target=${api_url}"

  local key access_token app_role
  key="$(local_publishable_key)"
  if [ -z "$key" ]; then
    echo "[smoke_app_role_claim] FAIL: no publishable key (.env.local NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY or 'supabase status')."
    return 1
  fi

  # Password-grant login. The token is held in a variable and decoded locally;
  # it is NEVER printed (redaction policy of this file).
  access_token="$(curl -s --max-time 15 \
    -X POST "${api_url}/auth/v1/token?grant_type=password" \
    -H "apikey: ${key}" -H 'Content-Type: application/json' \
    -d "{\"email\":\"${SMOKE_CLAIM_EMAIL}\",\"password\":\"${SMOKE_CLAIM_PASSWORD}\"}" \
    | jq -r '.access_token // empty' 2>/dev/null || true)"
  if [ -z "$access_token" ]; then
    echo "[smoke_app_role_claim] FAIL: login failed for ${SMOKE_CLAIM_EMAIL}."
    echo "  Local: stack must be running and seeded (pnpm dev:start / supabase db reset)."
    echo "  Remote: override SUPABASE_API_URL + SMOKE_CLAIM_EMAIL + SMOKE_CLAIM_PASSWORD with a real account."
    return 1
  fi

  app_role="$(jwt_payload_json "$access_token" | jq -r '.app_role // empty' 2>/dev/null || true)"
  if [ -n "$app_role" ]; then
    echo "[smoke_app_role_claim] PASS: JWT carries app_role='${app_role}'."
    return 0
  fi

  echo "[smoke_app_role_claim] FAIL: login OK but the JWT has NO app_role claim — custom_access_token hook not active."
  echo "  Local:  GoTrue loads the hook env ONLY on 'supabase stop && supabase start' (NOT 'db reset' / 'docker restart')."
  echo "          Orphan reset? 'pkill -f \"supabase db reset\"' before re-checking."
  echo "  Remote: enable manually in Dashboard > Authentication > Hooks (config.toml covers local only)."
  echo "  Detail: docs/fork-guide.md ('app_role JWT claim') + ADR-0129."
  return 1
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
    smoke_email)           smoke_email "$@" ;;
    smoke_app_role_claim)  smoke_app_role_claim "$@" ;;
    "")                    echo "usage: smoke.sh {check_env_var|curl_endpoint|parse_supabase_status|check_existing_config|log_redacted|smoke_email|smoke_app_role_claim} [args]" >&2; exit 2 ;;
    *)                     echo "[ERROR] unknown command: $cmd" >&2; exit 2 ;;
  esac
fi
