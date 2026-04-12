#!/usr/bin/env bash
set -euo pipefail

# =============================================================================
# create-project.sh: Create a new project from the blueprint template
#
# Usage: ./scripts/create-project.sh <project-name> [--no-github] [--no-squash]
#
# Examples:
#   ./scripts/create-project.sh findmyhome
#   ./scripts/create-project.sh my-saas --no-github
# =============================================================================

BLUEPRINT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
PROJECT_NAME="${1:-}"
CREATE_GITHUB=true
SQUASH_MIGRATIONS=true

# Parse flags
shift || true
for arg in "$@"; do
  case "$arg" in
    --no-github) CREATE_GITHUB=false ;;
    --no-squash) SQUASH_MIGRATIONS=false ;;
    *) echo "Unknown flag: $arg"; exit 1 ;;
  esac
done

if [[ -z "$PROJECT_NAME" ]]; then
  echo "Usage: ./scripts/create-project.sh <project-name> [--no-github] [--no-squash]"
  echo ""
  echo "Flags:"
  echo "  --no-github   Skip GitHub repo creation"
  echo "  --no-squash   Keep all migrations as-is (don't squash to 3)"
  exit 1
fi

TARGET_DIR="$HOME/code/$PROJECT_NAME"

# Pre-flight checks
echo "=== Pre-flight checks ==="

if [[ -d "$TARGET_DIR" ]] && [[ "$(ls -A "$TARGET_DIR" 2>/dev/null)" ]]; then
  echo "ERROR: $TARGET_DIR exists and is not empty. Aborting."
  exit 1
fi

command -v docker >/dev/null 2>&1 || { echo "ERROR: Docker not found"; exit 1; }
docker info >/dev/null 2>&1 || { echo "ERROR: Docker not running"; exit 1; }
command -v supabase >/dev/null 2>&1 || { echo "ERROR: Supabase CLI not found"; exit 1; }
command -v pnpm >/dev/null 2>&1 || { echo "ERROR: pnpm not found"; exit 1; }

if $CREATE_GITHUB; then
  command -v gh >/dev/null 2>&1 || { echo "ERROR: GitHub CLI not found"; exit 1; }
  gh auth status >/dev/null 2>&1 || { echo "ERROR: GitHub CLI not authenticated"; exit 1; }
fi

echo "All checks passed."

# Step 1: Copy blueprint
echo ""
echo "=== Step 1: Copying blueprint to $TARGET_DIR ==="
mkdir -p "$TARGET_DIR"

rsync -a --exclude-from="$BLUEPRINT_DIR/.templateignore" \
  "$BLUEPRINT_DIR/" "$TARGET_DIR/"

echo "Copied $(find "$TARGET_DIR" -type f | wc -l | tr -d ' ') files."

# Step 2: Clean blueprint-specific content
echo ""
echo "=== Step 2: Cleaning blueprint-specific content ==="

# Clear files that should exist but be empty in new projects
: > "$TARGET_DIR/MEMORY.md"

# Rename CLAUDE.md.template to CLAUDE.md (Blueprint's CLAUDE.md is excluded)
if [[ -f "$TARGET_DIR/CLAUDE.md.template" ]]; then
  mv "$TARGET_DIR/CLAUDE.md.template" "$TARGET_DIR/CLAUDE.md"
  echo "Created CLAUDE.md from template."
fi

# Remove dogfood-output if it survived (belt and suspenders)
rm -rf "$TARGET_DIR/dogfood-output"

# Update package.json name
if command -v jq >/dev/null 2>&1; then
  tmp=$(mktemp)
  jq --arg name "$PROJECT_NAME" '.name = $name | .description = ""' "$TARGET_DIR/package.json" > "$tmp"
  mv "$tmp" "$TARGET_DIR/package.json"
  echo "Updated package.json name to '$PROJECT_NAME'."
else
  echo "WARNING: jq not found. Update package.json name manually."
fi

# Update supabase config.toml project_id
if [[ -f "$TARGET_DIR/supabase/config.toml" ]]; then
  sed -i '' "s/project_id = \"blueprint\"/project_id = \"$PROJECT_NAME\"/" "$TARGET_DIR/supabase/config.toml"
  echo "Updated supabase/config.toml project_id to '$PROJECT_NAME'."
fi

echo "Cleanup complete."

# Step 3: Squash migrations (optional)
if $SQUASH_MIGRATIONS; then
  echo ""
  echo "=== Step 3: Squashing migrations ==="

  # Check if blueprint Supabase is running
  BLUEPRINT_RUNNING=false
  if cd "$BLUEPRINT_DIR" && supabase status >/dev/null 2>&1; then
    BLUEPRINT_RUNNING=true
  fi

  if ! $BLUEPRINT_RUNNING; then
    echo "Starting blueprint Supabase for schema dump..."
    cd "$BLUEPRINT_DIR"
    supabase start >/dev/null 2>&1
    supabase db reset >/dev/null 2>&1
  fi

  # Generate dump
  cd "$BLUEPRINT_DIR"
  DUMP_FILE=$(mktemp)
  supabase db dump --local --schema public > "$DUMP_FILE" 2>/dev/null

  # Stop blueprint Supabase to free ports
  echo "Stopping blueprint Supabase..."
  cd "$BLUEPRINT_DIR"
  supabase stop >/dev/null 2>&1

  # Count original migrations
  ORIG_COUNT=$(ls "$TARGET_DIR/supabase/migrations/"*.sql 2>/dev/null | wc -l | tr -d ' ')

  # Clear target migrations
  rm -f "$TARGET_DIR/supabase/migrations/"*.sql

  # Split dump into 3 migrations
  # We use awk to split by section markers in the pg_dump output
  TIMESTAMP=$(date -u +%Y%m%d%H%M%S)
  TS1=$TIMESTAMP
  TS2=$((TIMESTAMP + 1))
  TS3=$((TIMESTAMP + 2))

  # Migration 1: Extensions + Functions (everything before CREATE TABLE)
  cat > "$TARGET_DIR/supabase/migrations/${TS1}_extensions_and_functions.sql" << 'SQLEOF'
-- =============================================================================
-- Migration 1/3: Extensions and Functions
-- Squashed from blueprint. Extensions, helper functions, RPCs.
-- =============================================================================

SQLEOF

  # Extract extensions from blueprint initial migration
  cat >> "$TARGET_DIR/supabase/migrations/${TS1}_extensions_and_functions.sql" << 'SQLEOF'
CREATE EXTENSION IF NOT EXISTS "moddatetime" WITH SCHEMA "extensions";
CREATE EXTENSION IF NOT EXISTS "pg_trgm" WITH SCHEMA "extensions";
CREATE EXTENSION IF NOT EXISTS "unaccent" WITH SCHEMA "extensions";
CREATE EXTENSION IF NOT EXISTS "pg_stat_statements" WITH SCHEMA "extensions";

DO $$ BEGIN
  CREATE EXTENSION IF NOT EXISTS "hypopg" WITH SCHEMA "extensions";
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'hypopg not available, skipping';
END $$;

DO $$ BEGIN
  CREATE EXTENSION IF NOT EXISTS "index_advisor" WITH SCHEMA "extensions";
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'index_advisor not available, skipping';
END $$;

SQLEOF

  # Extract functions from dump (everything from first CREATE FUNCTION to first CREATE TABLE)
  awk '/^CREATE OR REPLACE FUNCTION/,0' "$DUMP_FILE" | awk '/^CREATE TABLE/{exit} {print}' \
    >> "$TARGET_DIR/supabase/migrations/${TS1}_extensions_and_functions.sql"

  # Migration 2: Tables, indexes, triggers, FKs
  awk '/^CREATE TABLE/,/^ALTER TABLE.*ENABLE ROW LEVEL/{if(/^ALTER TABLE.*ENABLE ROW LEVEL/) exit; print}' "$DUMP_FILE" \
    > "$TARGET_DIR/supabase/migrations/${TS2}_core_schema.sql"

  # Add header
  sed -i '' '1i\
-- =============================================================================\
-- Migration 2/3: Core Schema\
-- Squashed from blueprint. Tables, indexes, triggers, foreign keys.\
-- =============================================================================\
' "$TARGET_DIR/supabase/migrations/${TS2}_core_schema.sql"

  # Add auth trigger
  cat >> "$TARGET_DIR/supabase/migrations/${TS2}_core_schema.sql" << 'SQLEOF'

-- Auth trigger: auto-create profile on signup
CREATE OR REPLACE TRIGGER "on_auth_user_created"
  AFTER INSERT ON "auth"."users"
  FOR EACH ROW EXECUTE FUNCTION "public"."auto_create_profile"();
SQLEOF

  # Migration 3: RLS, policies, grants
  awk '/^ALTER TABLE.*ENABLE ROW LEVEL/,0' "$DUMP_FILE" \
    > "$TARGET_DIR/supabase/migrations/${TS3}_rls_and_grants.sql"

  sed -i '' '1i\
-- =============================================================================\
-- Migration 3/3: RLS, Policies, and Grants\
-- Squashed from blueprint. Row-level security, policies, role grants.\
-- =============================================================================\
' "$TARGET_DIR/supabase/migrations/${TS3}_rls_and_grants.sql"

  # Add realtime publication if not present
  if ! grep -q "supabase_realtime" "$TARGET_DIR/supabase/migrations/${TS3}_rls_and_grants.sql"; then
    echo "" >> "$TARGET_DIR/supabase/migrations/${TS3}_rls_and_grants.sql"
    echo 'ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;' >> "$TARGET_DIR/supabase/migrations/${TS3}_rls_and_grants.sql"
  fi

  NEW_COUNT=$(ls "$TARGET_DIR/supabase/migrations/"*.sql 2>/dev/null | wc -l | tr -d ' ')
  echo "Squashed $ORIG_COUNT migrations into $NEW_COUNT files."

  rm -f "$DUMP_FILE"
else
  echo ""
  echo "=== Step 3: Skipping migration squash (--no-squash) ==="
fi

# Step 4: Initialize git
echo ""
echo "=== Step 4: Initializing git ==="
cd "$TARGET_DIR"
git init -b main >/dev/null 2>&1
git add .
git commit -m "chore: initial setup from blueprint" >/dev/null 2>&1
echo "Created initial commit on main."

# Step 5: GitHub repo (optional)
if $CREATE_GITHUB; then
  echo ""
  echo "=== Step 5: Creating GitHub repo ==="
  gh repo create "$PROJECT_NAME" --private --source=. --push 2>/dev/null || {
    echo "Repo may already exist. Connecting..."
    GH_USER=$(gh api user --jq '.login')
    git remote add origin "https://github.com/$GH_USER/$PROJECT_NAME.git" 2>/dev/null || \
      git remote set-url origin "https://github.com/$GH_USER/$PROJECT_NAME.git"
    git push -u origin main
  }
  git checkout -b dev >/dev/null 2>&1
  git push -u origin dev 2>/dev/null
  echo "Pushed main + dev branches."
else
  echo ""
  echo "=== Step 5: Skipping GitHub (--no-github) ==="
  git checkout -b dev >/dev/null 2>&1
fi

# Done
echo ""
echo "=== Done! ==="
echo ""
echo "Project created at: $TARGET_DIR"
echo ""
echo "Next steps:"
echo "  cd $TARGET_DIR"
echo "  pnpm install"
echo "  supabase start"
echo "  supabase db reset"
echo "  pnpm dev"
echo ""
echo "Then customize:"
echo "  1. CLAUDE.md (fill in <FILL_IN> placeholders: project purpose, routes, PM tool)"
echo "  2. .claude/rules/supabase-project.md (fill in preview/prod Supabase refs)"
echo "  3. Email provider (if not using Resend)"
echo "  4. Domain schema (your project's tables)"
echo "  5. Supabase remote + Vercel + domain"
