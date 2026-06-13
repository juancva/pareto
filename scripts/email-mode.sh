#!/usr/bin/env bash
#
# Toggle the send-email-hook delivery target between Mailpit (local capture) and
# Resend (real inbox), then reload the edge runtime so the change takes effect.
#
# Why a restart is required: the send-email-hook reads LOCAL_EMAIL_CAPTURE via
# Deno.env.get, which is the container's process env, set at container creation
# from supabase/functions/.env. A `docker restart` keeps the old values; only a
# full `supabase stop && start` re-injects the file. See app-snapshot DEBT-018.
#
# Usage:
#   bash scripts/email-mode.sh mailpit   # capture all auth/welcome mail in Mailpit (test-safe)
#   bash scripts/email-mode.sh resend    # send real mail via Resend to real inboxes
#   bash scripts/email-mode.sh status    # print the current mode (no restart)
#
# Default operative mode is Mailpit (scripts/dev-start.sh writes it on every
# startup). Resend mode is an explicit opt-in for human delivery testing; flip
# back to Mailpit before running e2e (the email specs poll Mailpit).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
EF_ENV="$ROOT/supabase/functions/.env"
WEB_ENV="$ROOT/apps/web/.env.local"
mode="${1:-status}"

read_capture() {
  grep -E '^LOCAL_EMAIL_CAPTURE=' "$EF_ENV" 2>/dev/null | head -1 | cut -d= -f2 || echo ""
}

print_status() {
  local v; v="$(read_capture)"
  if [ "$v" = "true" ]; then
    echo "email mode: MAILPIT (capture) — auth/welcome mail goes to http://127.0.0.1:54324, no real send"
  elif [ "$v" = "false" ]; then
    echo "email mode: RESEND (real inbox) — auth/welcome mail is sent for real. Flip to mailpit before e2e."
  else
    echo "email mode: UNKNOWN (LOCAL_EMAIL_CAPTURE='${v:-unset}' in supabase/functions/.env)"
  fi
}

case "$mode" in
  status) print_status; exit 0 ;;
  mailpit) target="true" ;;
  resend) target="false" ;;
  *) echo "usage: bash scripts/email-mode.sh [mailpit|resend|status]"; exit 1 ;;
esac

if [ ! -f "$EF_ENV" ]; then
  echo "✗ $EF_ENV not found. Run pnpm dev:start first."; exit 1
fi

current="$(read_capture)"
if [ "$current" = "$target" ]; then
  echo "Already in $mode mode (no change)."; print_status; exit 0
fi

# Resend mode needs a real RESEND_API_KEY in the EF env. Copy it from the web env
# if absent (the EF reads functions/.env, NOT apps/web/.env.local).
if [ "$mode" = "resend" ] && ! grep -q '^RESEND_API_KEY=re_' "$EF_ENV"; then
  if grep -q '^RESEND_API_KEY=re_' "$WEB_ENV" 2>/dev/null; then
    grep '^RESEND_API_KEY=' "$WEB_ENV" >> "$EF_ENV"
    echo "Copied RESEND_API_KEY from apps/web/.env.local into functions/.env"
  else
    echo "✗ Resend mode needs RESEND_API_KEY (re_...) in $EF_ENV or $WEB_ENV. Aborting."; exit 1
  fi
fi

# Flip the flag. Use temp+mv (portable across macOS/BSD and GNU/Linux sed; `sed -i`
# in-place syntax differs between them and would break forks on Linux/CI).
tmp="$(mktemp)"
sed "s/^LOCAL_EMAIL_CAPTURE=.*/LOCAL_EMAIL_CAPTURE=$target/" "$EF_ENV" > "$tmp" && mv "$tmp" "$EF_ENV"

echo "Reloading Supabase so the edge runtime picks up the new mode (~1 min)..."
set -a; . "$EF_ENV"; set +a
(cd "$ROOT" && pnpm supabase:stop >/dev/null 2>&1 || true)
(cd "$ROOT" && pnpm supabase:start >/dev/null 2>&1)

echo "✓ Switched to $mode."
print_status
