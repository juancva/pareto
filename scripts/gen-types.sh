#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
source scripts/local-ports.sh

CLI_VERSION="$(sed -n "s/^  SUPABASE_CLI: [\"']\(.*\)[\"']$/\1/p" .github/workflows/web-ci.yml)"
[ -n "$CLI_VERSION" ] || { echo "ERROR: SUPABASE_CLI not found in web-ci.yml"; exit 1; }

GENERATED="$(mktemp)"
trap 'rm -f "$GENERATED"' EXIT

npx --yes "supabase@$CLI_VERSION" gen types typescript --local > "$GENERATED"

for copy in packages/types/src/database.types.ts supabase/functions/_shared/database.types.ts; do
  pnpm exec prettier --stdin-filepath "$copy" < "$GENERATED" > "$copy"
done

READ_MAP=packages/hooks/src/reads/read-map.generated.ts
docker exec -i "supabase_db_$(config_project_id supabase/config.toml)" \
  psql -U postgres -d postgres -v ON_ERROR_STOP=1 -qAt < scripts/scan-client-functions.sql |
  node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/read-map.mts > "$GENERATED"
pnpm exec prettier --stdin-filepath "$READ_MAP" < "$GENERATED" > "$READ_MAP"
