#!/usr/bin/env bash
set -euo pipefail

ROOT="$(dirname "$0")/.."
CLI_VERSION="$(sed -n "s/^  SUPABASE_CLI: [\"']\(.*\)[\"']$/\1/p" "$ROOT/.github/workflows/web-ci.yml")"
[ -n "$CLI_VERSION" ] || { echo "ERROR: SUPABASE_CLI not found in web-ci.yml" >&2; exit 1; }

names_its_target() {
  case " $* " in
    *" --remote"* | *" --project-id"*) return 0 ;;
    *) return 1 ;;
  esac
}

uses_local_database() {
  case " $* " in
    *" migration new "* | *" migrations new "*) return 1 ;;
    *" start "* | *" stop "* | *" db "* | *" migration "* | *" migrations "* | *" seed "* | *" storage "* | *" functions serve "*) return 0 ;;
    *) return 1 ;;
  esac
}

subcommand() {
  local names=()
  while [ $# -gt 0 ] && [ "${#names[@]}" -lt 2 ]; do
    case "$1" in
      --workdir | --profile | --network-id | --dns-resolver | --output | -o | --output-format | --agent | --log-level) shift ;;
      -*) ;;
      *) names+=("$1") ;;
    esac
    [ $# -eq 0 ] || shift
  done
  echo "${names[*]:-}"
}

falls_back_to_the_linked_project() {
  local word names_a_project=false
  for word in "$@"; do
    case "$word" in
      --help | -h) return 1 ;;
      --remote | --remote= | --linked) return 0 ;;
      --remote=*) names_a_project=true ;;
    esac
  done
  ! "$names_a_project" || return 1
  case "$(subcommand "$@")" in
    "functions deploy" | "functions delete" | "functions download" | "functions list" | "config push" | "config diff") return 0 ;;
    "secrets "* | "branches "* | "domains "* | "sso "* | "backups "* | "encryption "* | "postgres-config "* | "network-bans "* | "network-restrictions "* | "ssl-enforcement "*) return 0 ;;
    *) return 1 ;;
  esac
}

if falls_back_to_the_linked_project "$@"; then
  echo "ERROR: this command would reach whichever project is linked. Name it with --remote=<ref>. The refs are in .claude/rules/supabase-project.md." >&2
  exit 1
fi

if uses_local_database "$@" && ! names_its_target "$@"; then
  bash "$ROOT/scripts/local-ports.sh" --own-database > /dev/null
  export SUPABASE_DB_SEED_ENABLED=true SUPABASE_DB_SEED_SQL_PATHS=./seed.sql
fi

FUNCTIONS_ENV="$ROOT/supabase/functions/.env"
if [ -f "$FUNCTIONS_ENV" ]; then
  SEND_EMAIL_HOOK_SECRET="$(sed -nE 's/^SEND_EMAIL_HOOK_SECRET="?([^"]*)"?$/\1/p' "$FUNCTIONS_ENV" | tail -1)"
  export SEND_EMAIL_HOOK_SECRET
fi

deploys_migrations() {
  case " $* " in
    *" --dry-run"* | *" --help "* | *" -h "*) return 1 ;;
    *" db push "* | *" db reset "* | *" migration up "* | *" migrations up "* | *" migration down "* | *" migrations down "*) names_its_target "$@" ;;
    *) return 1 ;;
  esac
}

if deploys_migrations "$@"; then
  exec node "$ROOT/scripts/deploy-migrations.mjs" "supabase@$CLI_VERSION" "$@"
fi

exec npx --yes --loglevel=error "supabase@$CLI_VERSION" "$@"
