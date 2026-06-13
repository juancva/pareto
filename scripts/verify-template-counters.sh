#!/usr/bin/env bash
# verify-template-counters.sh
#
# Compares numeric counters in README.md and docs/product/template-capabilities.md
# against actual code reality. Prints a drift table.
#
# Exit codes:
#   0 = all counters match
#   1 = drift detected
#   2 = script error (missing files, not in Pareto root)
#
# Usage:
#   ./scripts/verify-template-counters.sh           # human-readable table
#   ./scripts/verify-template-counters.sh --json    # JSON output for skills
#   ./scripts/verify-template-counters.sh --quiet   # exit code only

set -u

MODE="${1:-table}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT" || { echo "ERROR: cannot cd to repo root" >&2; exit 2; }

[ -f "README.md" ] || { echo "ERROR: README.md not found (not in Pareto root?)" >&2; exit 2; }
[ -f "docs/product/template-capabilities.md" ] || { echo "ERROR: template-capabilities.md not found (not a template project)" >&2; exit 2; }

# ---- Actual counters (deterministic greps) ----

actual_adrs=$(find docs/decisions -maxdepth 1 -name "0*.md" 2>/dev/null | wc -l | tr -d ' ')
# Distinct function names (dedupes "create or replace function foo" run multiple times across migrations)
actual_rpcs=$(grep -hiE "^create (or replace )?function" supabase/migrations/*.sql 2>/dev/null | sed -E 's/^create (or replace )?function //I; s/^public\.//; s/[ (].*//' | sort -u | wc -l | tr -d ' ')
actual_query_keys=$(find packages/hooks/src/query-keys -maxdepth 1 -name "*.ts" 2>/dev/null | wc -l | tr -d ' ')
actual_shadcn=$(find apps/web/components/ui -maxdepth 1 -name "*.tsx" 2>/dev/null | wc -l | tr -d ' ')
# Standards migrated to progressive-disclosure skills (ADR-0133): count reference files
# across the project skill (in-repo) + the user skill (if present). The legacy "~207 standards"
# corpus is now ~17 reference files, so the README/template-cap claims are info-only below.
actual_standards=$(find .claude/skills/project-standards/reference "$HOME/.claude/skills/standards/reference" -maxdepth 1 -name "*.md" 2>/dev/null | wc -l | tr -d ' ')
actual_pnpm_scripts=$(node -e "console.log(Object.keys(require('./package.json').scripts).length)" 2>/dev/null || echo "?")
actual_migrations=$(find supabase/migrations -maxdepth 1 -name "*.sql" 2>/dev/null | wc -l | tr -d ' ')
actual_edge_functions=$(find supabase/functions -maxdepth 1 -mindepth 1 -type d 2>/dev/null | wc -l | tr -d ' ')

# ---- Claimed counters (regex extraction from docs) ----
# Each helper grabs the first numeric match for a pattern. Empty if not found.

extract_first() {
  local file="$1"
  local pattern="$2"
  grep -oE "$pattern" "$file" 2>/dev/null | head -1 | grep -oE "[0-9]+" | head -1
}

readme_adrs=$(extract_first README.md "[0-9]+\+? ADRs")
readme_rpcs=$(extract_first README.md "[0-9]+\+? RPCs")
readme_tests=$(extract_first README.md "[0-9]+\+? tests")
readme_shadcn=$(extract_first README.md "[0-9]+ shadcn")
readme_standards=$(extract_first README.md "[0-9]+ (coding )?standards")
readme_tables=$(extract_first README.md "[0-9]+ tables with")

tc_file="docs/product/template-capabilities.md"
tc_adrs=$(extract_first "$tc_file" "[0-9]+\+? ADRs")
tc_query_keys=$(extract_first "$tc_file" "[0-9]+ query key factories")
tc_pnpm_scripts=$(extract_first "$tc_file" "[0-9]+ root pnpm scripts")
tc_standards=$(extract_first "$tc_file" "[0-9]+\+? standards")

# ---- Drift detection ----

drift=0

check() {
  local label="$1"
  local claimed="$2"
  local actual="$3"
  local source="$4"
  local info_only="${5:-0}"  # 1 = informational only, never marks drift

  if [ -z "$claimed" ]; then
    status="not-found"
  elif [ "$claimed" = "$actual" ]; then
    status="OK"
  elif [ "$info_only" = "1" ]; then
    status="INFO"
  else
    status="DRIFT"
    drift=1
  fi

  if [ "$MODE" = "table" ]; then
    printf "  %-35s %-12s %-12s %s (%s)\n" "$label" "$claimed" "$actual" "$status" "$source"
  elif [ "$MODE" = "--json" ]; then
    printf '  {"label":"%s","claimed":"%s","actual":"%s","status":"%s","source":"%s"},\n' \
      "$label" "$claimed" "$actual" "$status" "$source"
  fi
}

if [ "$MODE" = "table" ]; then
  echo "Template counter verification (Pareto)"
  echo "======================================"
  printf "  %-35s %-12s %-12s %s\n" "Counter" "Claimed" "Actual" "Status (source)"
  printf "  %-35s %-12s %-12s %s\n" "-------" "-------" "------" "---------------"
elif [ "$MODE" = "--json" ]; then
  echo "["
fi

check "ADRs (README)"               "$readme_adrs"      "$actual_adrs"        "README.md"
check "ADRs (template-capabilities)" "$tc_adrs"          "$actual_adrs"        "template-capabilities.md"
check "RPCs (README, info-only)"    "$readme_rpcs"      "$actual_rpcs"        "README.md (RPC+trigger+helper mixed; manual judgement)" 1
check "shadcn components (README)"  "$readme_shadcn"    "$actual_shadcn"      "README.md"
check "standards (README, info-only)" "$readme_standards" "$actual_standards" "README.md (legacy rule-count vs skill reference-file count; manual judgement)" 1
check "tables (README, info-only)"  "$readme_tables"    "$actual_migrations"  "README.md (migrations != tables; manual judgement)" 1
check "query key factories"         "$tc_query_keys"    "$actual_query_keys"  "template-capabilities.md"
check "root pnpm scripts"           "$tc_pnpm_scripts"  "$actual_pnpm_scripts" "template-capabilities.md"
check "standards (template-cap., info-only)" "$tc_standards" "$actual_standards" "template-capabilities.md (legacy rule-count vs skill reference-file count; manual judgement)" 1

# Tests claim is checked manually (cannot run suite without side effects)
if [ "$MODE" = "table" ] && [ -n "$readme_tests" ]; then
  echo "  Note: README claims ${readme_tests}+ tests. Verify with \`pnpm test\` or app-snapshot.md."
fi

if [ "$MODE" = "--json" ]; then
  echo "  {}"
  echo "]"
elif [ "$MODE" = "table" ]; then
  echo ""
  if [ $drift -eq 0 ]; then
    echo "Result: all counters match real code."
  else
    echo "Result: DRIFT detected. Update README.md or template-capabilities.md to match actual counts."
    echo ""
    echo "Reference (deterministic counts):"
    echo "  Edge Functions: $actual_edge_functions"
    echo "  Migrations:     $actual_migrations"
  fi
fi

exit $drift
