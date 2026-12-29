#!/usr/bin/env bash
set -euo pipefail

ROOT="$(dirname "$0")/.."
CLI_VERSION="$(sed -n "s/^  SUPABASE_CLI: [\"']\(.*\)[\"']$/\1/p" "$ROOT/.github/workflows/web-ci.yml")"
[ -n "$CLI_VERSION" ] || { echo "ERROR: SUPABASE_CLI not found in web-ci.yml" >&2; exit 1; }

names_its_target() {
  case " $* " in
    *" --remote"* | *" --linked "* | *" --project-id"* | *" --project-ref"* | *" --workdir"* | *" --db-url"*) return 0 ;;
    *) return 1 ;;
  esac
}

uses_local_database() {
  case " $* " in
    *" migration new "*) return 1 ;;
    *" start "* | *" stop "* | *" db "* | *" migration "* | *" seed "* | *" functions serve "*) return 0 ;;
    *) return 1 ;;
  esac
}

if uses_local_database "$@" && ! names_its_target "$@"; then
  bash "$ROOT/scripts/local-ports.sh" --own-database > /dev/null
fi

FUNCTIONS_ENV="$ROOT/supabase/functions/.env"
if [ -f "$FUNCTIONS_ENV" ]; then
  SEND_EMAIL_HOOK_SECRET="$(sed -nE 's/^SEND_EMAIL_HOOK_SECRET="?([^"]*)"?$/\1/p' "$FUNCTIONS_ENV" | tail -1)"
  export SEND_EMAIL_HOOK_SECRET
fi

exec npx --yes --loglevel=error "supabase@$CLI_VERSION" "$@"
