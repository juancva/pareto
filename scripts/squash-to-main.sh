#!/bin/bash
set -euo pipefail

# Squash dev -> main: consolidate migrations and create a clean milestone commit.
# Run from project root while on `dev` branch.
#
# Why manual squash instead of `supabase migration squash`:
# CLI v2.84.2 through v2.98.2 emit a baseline whose CREATE TABLE order is
# wrong; `supabase db reset` then fails on seed.sql with "relation X does
# not exist". The workaround uses `supabase db dump --local` (correct order)
# plus the auth/storage tail extracted from the previous main baseline,
# plus a final `RESET search_path` so seed.sql resolves unqualified names
# in the same connection. Last verified failing on 2026-05-07 (v2.98.2).
# Re-test `supabase migration squash` periodically; replace this script if
# fixed.

CURRENT_BRANCH=$(git branch --show-current)
if [ "$CURRENT_BRANCH" != "dev" ]; then
  echo "Error: must be on 'dev' branch (currently on '$CURRENT_BRANCH')"
  exit 1
fi

if ! git diff-index --quiet HEAD --; then
  echo "Error: uncommitted changes on dev. Commit or stash first."
  exit 1
fi

LATEST=$(ls supabase/migrations/ | sort | tail -1)
TIMESTAMP="${LATEST%%_*}"
NEW_BASELINE="supabase/migrations/${TIMESTAMP}_squashed_baseline.sql"
# Select the squashed baseline by name, not `head -1`: once main carries more
# than the baseline (e.g. a follow-up migration that sorts alphabetically first),
# `head -1` grabs the wrong file and the auth/storage tail markers are missing.
PREV_MAIN_BASELINE=$(git ls-tree main supabase/migrations/ --name-only | grep '_squashed_baseline\.sql$' | head -1)
# Fallback for the very first squash, when main has no *_squashed_baseline.sql yet.
[ -z "$PREV_MAIN_BASELINE" ] && PREV_MAIN_BASELINE=$(git ls-tree main supabase/migrations/ --name-only | head -1)

if [ -z "$PREV_MAIN_BASELINE" ]; then
  echo "Error: cannot find baseline migration on main."
  exit 1
fi

echo "==> Step 1a: Apply current dev migrations to local DB"
supabase db reset

echo "==> Step 1b: Dump public schema to /tmp/public-only.sql"
supabase db dump --local -f /tmp/public-only.sql

echo "==> Step 1c: Extract auth/storage tail from previous main baseline"
git show "main:${PREV_MAIN_BASELINE}" > /tmp/main-baseline.sql
START=$(grep -n "Dumped schema changes for auth and storage" /tmp/main-baseline.sql | head -1 | cut -d: -f1)
END=$(grep -n "RESET search_path" /tmp/main-baseline.sql | head -1 | cut -d: -f1)
if [ -z "$START" ] || [ -z "$END" ]; then
  echo "Error: cannot locate auth/storage tail markers in main baseline."
  echo "Verify the baseline ends with: -- Dumped schema changes for auth and storage ... RESET search_path;"
  exit 1
fi
sed -n "$((START - 3)),${END}p" /tmp/main-baseline.sql > /tmp/auth-storage-tail.sql

echo "==> Step 1d: Combine into new baseline + remove old migrations"
cat /tmp/public-only.sql /tmp/auth-storage-tail.sql > "$NEW_BASELINE"
find supabase/migrations -type f -name '*.sql' ! -name "$(basename "$NEW_BASELINE")" -delete

echo "==> Step 2: Verify schema from scratch"
supabase db reset

echo "==> Step 2b: Verify post-squash security hardening (ADR-0096)"
# pg_dump drops function REVOKEs, realtime.messages policies, and storage role
# scoping on every squash. This probe fails the squash if any of the three
# regressed, forcing the hardening migration to be re-applied before commit.
# Derive the container name from project_id so this works in forks (the local DB
# container is supabase_db_<project_id>); reuses the dev-start.sh:282 pattern.
PROJECT_ID=$(grep -E '^project_id' supabase/config.toml | sed -E 's/project_id = "(.*)"/\1/')
docker exec -i "supabase_db_${PROJECT_ID}" psql -U postgres -d postgres \
  < scripts/verify-post-squash-hardening.sql

echo "==> Step 3: Commit squashed baseline on dev"
git add supabase/migrations/
git commit -m "chore(db): squash migrations into single baseline"

echo "==> Step 4: Merge to main (squash)"
git checkout main
git merge --squash dev

echo ""
echo "Ready to commit. Write a meaningful message, e.g.:"
echo "  git commit -m 'feat: Milestone X - description'"
echo ""
echo "After committing, sync dev:"
echo "  git checkout dev && git merge main"
