#!/usr/bin/env bash
set -euo pipefail

ROOT="$(dirname "$0")/.."
CLI_VERSION="$(sed -n "s/^  SUPABASE_CLI: [\"']\(.*\)[\"']$/\1/p" "$ROOT/.github/workflows/web-ci.yml")"
[ -n "$CLI_VERSION" ] || { echo "ERROR: SUPABASE_CLI not found in web-ci.yml" >&2; exit 1; }

FUNCTIONS_ENV="$ROOT/supabase/functions/.env"
if [ -f "$FUNCTIONS_ENV" ]; then
  SEND_EMAIL_HOOK_SECRET="$(sed -nE 's/^SEND_EMAIL_HOOK_SECRET="?([^"]*)"?$/\1/p' "$FUNCTIONS_ENV" | tail -1)"
  export SEND_EMAIL_HOOK_SECRET
fi

exec npx --yes --loglevel=error "supabase@$CLI_VERSION" "$@"
