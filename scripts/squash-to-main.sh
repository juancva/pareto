#!/bin/bash
set -euo pipefail

# Squash dev → main: consolidate migrations and create a clean milestone commit.
# Run from project root while on `dev` branch.

CURRENT_BRANCH=$(git branch --show-current)
if [ "$CURRENT_BRANCH" != "dev" ]; then
  echo "Error: must be on 'dev' branch (currently on '$CURRENT_BRANCH')"
  exit 1
fi

# Check for uncommitted changes
if ! git diff-index --quiet HEAD --; then
  echo "Error: uncommitted changes on dev. Commit or stash first."
  exit 1
fi

echo "==> Step 1: Squash migrations"
supabase migration squash

echo "==> Step 2: Verify schema from scratch"
supabase db reset

echo "==> Step 3: Merge to main (squash)"
git checkout main
git merge --squash dev

echo ""
echo "Ready to commit. Write a meaningful message, e.g.:"
echo "  git commit -m 'feat: Phase 1 — Foundation + Core Features'"
echo ""
echo "After committing, sync dev:"
echo "  git checkout dev && git merge main"
