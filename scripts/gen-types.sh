#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

CLI_VERSION="$(sed -n "s/^  SUPABASE_CLI: [\"']\(.*\)[\"']$/\1/p" .github/workflows/web-ci.yml)"
[ -n "$CLI_VERSION" ] || { echo "ERROR: SUPABASE_CLI not found in web-ci.yml"; exit 1; }

GENERATED="$(mktemp)"
trap 'rm -f "$GENERATED"' EXIT

npx --yes "supabase@$CLI_VERSION" gen types typescript --local > "$GENERATED"

for copy in packages/types/src/database.types.ts supabase/functions/_shared/database.types.ts; do
  pnpm exec prettier --stdin-filepath "$copy" < "$GENERATED" > "$copy"
done
