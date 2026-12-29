#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
EF_ENV="$ROOT/supabase/functions/.env"
# shellcheck source=scripts/local-ports.sh
source "$ROOT/scripts/local-ports.sh"
mode="${1:-status}"

read_capture() {
  grep -E '^LOCAL_EMAIL_CAPTURE=' "$EF_ENV" 2>/dev/null | tail -1 | cut -d= -f2 || echo ""
}

print_status() {
  local v; v="$(read_capture)"
  if [ "$v" = "true" ]; then
    echo "email mode: MAILPIT (capture): auth/welcome mail goes to http://127.0.0.1:$(config_port "$ROOT/supabase/config.toml" local_smtp port), no real send"
  elif [ "$v" = "false" ]; then
    echo "email mode: RESEND (real inbox): every email goes to EMAIL_REDIRECT_TO. Flip to mailpit before e2e."
  else
    echo "email mode: UNKNOWN (LOCAL_EMAIL_CAPTURE='${v:-unset}' in supabase/functions/.env)"
  fi
}

case "$mode" in
  status) print_status; exit 0 ;;
  assert)
    if [ "$(read_capture)" = "true" ]; then exit 0; fi
    print_status >&2
    echo "✗ The E2E specs read their mail in Mailpit, which stays empty in this mode. Run:" >&2
    echo "    pnpm email:mailpit    # changes the mode and restarts Supabase (~1 min)" >&2
    echo "    E2E=1 pnpm turbo test:e2e --filter=@repo/web" >&2
    exit 1 ;;
  mailpit) target="true" ;;
  resend) target="false" ;;
  *) echo "usage: bash scripts/email-mode.sh [mailpit|resend|status|assert]"; exit 1 ;;
esac

if [ ! -f "$EF_ENV" ]; then
  echo "✗ $EF_ENV not found. Run pnpm dev:start first."; exit 1
fi

run_env="$(set -a; . "$EF_ENV" || exit 1; echo "${ENV:-}")"
if [ "$mode" = "resend" ] && [ "$run_env" = "production" ]; then
  echo "✗ ENV=production is set in $EF_ENV or in this shell, so Resend mode would write to the real recipients. Remove it and try again. Aborting." >&2; exit 1
fi

current="$(read_capture)"
if [ "$current" = "$target" ]; then
  echo "Already in $mode mode (no change)."; print_status; exit 0
fi

if [ "$mode" = "resend" ] && ! grep -q '^RESEND_API_KEY=re_' "$EF_ENV"; then
  echo "✗ Resend mode needs RESEND_API_KEY (re_...) in $EF_ENV. Aborting."; exit 1
fi

if [ "$mode" = "resend" ] && ! grep -Eq '^EMAIL_REDIRECT_TO="?[^"[:space:]]+' "$EF_ENV"; then
  echo "✗ Resend mode needs EMAIL_REDIRECT_TO (your own inbox) in $EF_ENV: outside production every email goes there. Aborting."; exit 1
fi

(cd "$ROOT" && assert_own_database supabase/config.toml)

echo "Reloading Supabase so the edge runtime picks up the new mode (~1 min)..."
if ! (cd "$ROOT" && pnpm supabase:stop >/dev/null); then
  echo "✗ Supabase did not stop, so the mode has not changed." >&2; exit 1
fi

tmp="$(mktemp)"
awk -v setting="LOCAL_EMAIL_CAPTURE=$target" '
  /^LOCAL_EMAIL_CAPTURE=/ { if (!written++) print setting; next }
  { print }
  END { if (!written) print setting }' "$EF_ENV" > "$tmp" && mv "$tmp" "$EF_ENV"
set -a; . "$EF_ENV"; set +a
if [ "$LOCAL_EMAIL_CAPTURE" != "$target" ]; then
  echo "✗ $EF_ENV still sets LOCAL_EMAIL_CAPTURE=$LOCAL_EMAIL_CAPTURE on another line. Remove it, then run pnpm dev:start." >&2; exit 1
fi
if ! (cd "$ROOT" && pnpm supabase:start >/dev/null); then
  echo "✗ The mode is now $mode, but Supabase did not start. Fix the error above and run pnpm dev:start." >&2; exit 1
fi

echo "✓ Switched to $mode."
print_status
