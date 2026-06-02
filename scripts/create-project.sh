#!/usr/bin/env bash
set -euo pipefail

# Portable sed in-place: macOS uses -i '', GNU sed uses -i
if sed --version 2>/dev/null | grep -q GNU; then
  sedi() { sed -i "$@"; }
else
  sedi() { sed -i '' "$@"; }
fi

# =============================================================================
# create-project.sh: Create a new project from the pareto template
#
# Usage: ./scripts/create-project.sh <project-name> [--no-github] [--no-squash]
#
# Examples:
#   ./scripts/create-project.sh findmyhome
#   ./scripts/create-project.sh my-saas --no-github
#
# shadcn/ui primitive note (ADR-0076, 2026-04-13):
#   New projects should use Base UI as the primitive: base-vega preset.
#   pnpm dlx shadcn@latest init --style base-vega
#
#   If forking BEFORE Pareto tags base-ui-complete, use the legacy Radix preset:
#   pnpm dlx shadcn@latest init --preset b1Z5tkzpI  (blue/Radix)
#   pnpm dlx shadcn@latest init --preset bIkeymG    (neutral/Radix)
#
#   Standard: agent-os/standards/frontend/design-system-primitive.md
# =============================================================================

PARETO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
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

# Step 1: Copy pareto
echo ""
echo "=== Step 1: Copying pareto to $TARGET_DIR ==="
mkdir -p "$TARGET_DIR"

rsync -a --exclude-from="$PARETO_DIR/.templateignore" \
  "$PARETO_DIR/" "$TARGET_DIR/"

echo "Copied $(find "$TARGET_DIR" -type f | wc -l | tr -d ' ') files."

# Step 2: Clean pareto-specific content
echo ""
echo "=== Step 2: Cleaning pareto-specific content ==="

# Clear files that should exist but be empty in new projects
: > "$TARGET_DIR/MEMORY.md"

# Rename CLAUDE.md.template to CLAUDE.md (Pareto's CLAUDE.md is excluded)
if [[ -f "$TARGET_DIR/CLAUDE.md.template" ]]; then
  mv "$TARGET_DIR/CLAUDE.md.template" "$TARGET_DIR/CLAUDE.md"
  echo "Created CLAUDE.md from template."
fi

# Remove dogfood-output if it survived (belt and suspenders)
rm -rf "$TARGET_DIR/dogfood-output"

# Filter docs/index.yml: drop entries whose path matches .templateignore
# (Pareto-internal ADRs are excluded by rsync but still referenced in index.yml;
# without this step every fork loads a broken Master Map.)
if [[ -f "$TARGET_DIR/docs/index.yml" ]]; then
  TMP_INDEX=$(mktemp)
  python3 - "$PARETO_DIR/.templateignore" "$TARGET_DIR/docs/index.yml" "$TMP_INDEX" <<'PYEOF'
import sys, re
ignore_file, index_file, out_file = sys.argv[1], sys.argv[2], sys.argv[3]
ignored = set()
with open(ignore_file) as f:
    for line in f:
        line = line.strip()
        if not line or line.startswith('#'):
            continue
        if line.startswith('docs/'):
            ignored.add(line[len('docs/'):])
with open(index_file) as f:
    lines = f.readlines()
out, i = [], 0
while i < len(lines):
    m = re.match(r'^(\s*)- path:\s*(\S+)', lines[i])
    if m:
        indent, path = m.group(1), m.group(2)
        if any(path == ig or path.startswith(ig.rstrip('/') + '/') for ig in ignored):
            i += 1
            while i < len(lines) and lines[i].startswith(indent + '    '):
                i += 1
            continue
    out.append(lines[i])
    i += 1
with open(out_file, 'w') as f:
    f.writelines(out)
PYEOF
  mv "$TMP_INDEX" "$TARGET_DIR/docs/index.yml"
  echo "Filtered docs/index.yml: stripped entries matching .templateignore."
fi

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
  sedi "s/project_id = \"pareto\"/project_id = \"$PROJECT_NAME\"/" "$TARGET_DIR/supabase/config.toml"
  echo "Updated supabase/config.toml project_id to '$PROJECT_NAME'."
fi

echo "Cleanup complete."

# Step 2.5: Assign unique ports (avoid conflicts with other local projects)
echo ""
echo "=== Step 2.5: Assigning unique ports ==="

# Scan existing projects for the highest API port in use
# Assumes projects live under ~/code/ (adjust if different)
MAX_API_PORT=54321
for toml in "$HOME/code/"*/supabase/config.toml; do
  [ -f "$toml" ] || continue
  # Skip pareto and the new project itself (may exist from a failed run)
  [[ "$toml" == *"/pareto/"* ]] && continue
  [[ "$toml" == *"/$PROJECT_NAME/"* ]] && continue
  # Read the API port specifically (scoped to [api] section)
  # `|| true` keeps a sibling project without a parseable [api] port from
  # aborting the whole fork under `set -euo pipefail`.
  PORT_VAL=$(grep -A5 '^\[api\]' "$toml" 2>/dev/null | grep -E '^\s*port\s*=' | head -1 | grep -oE '[0-9]+' || true)
  if [ -n "$PORT_VAL" ] && [ "$PORT_VAL" -gt "$MAX_API_PORT" ]; then
    MAX_API_PORT=$PORT_VAL
  fi
done

# Calculate slot: pareto=0, first fork=1, etc.
SLOT=$(( (MAX_API_PORT - 54321) / 10 + 1 ))
OFFSET=$(( SLOT * 10 ))
DEV_PORT=$(( 3000 + SLOT ))

echo "  Port slot: $SLOT (offset +$OFFSET)"

# Verify no collision with existing projects
API_PORT_CHECK=$(( 54321 + OFFSET ))
for toml in "$HOME/code/"*/supabase/config.toml; do
  [ -f "$toml" ] || continue
  [[ "$toml" == *"/pareto/"* ]] && continue
  [[ "$toml" == *"/$PROJECT_NAME/"* ]] && continue
  if grep -q "port = $API_PORT_CHECK" "$toml"; then
    echo "ERROR: Port $API_PORT_CHECK already in use by $toml. Aborting."
    exit 1
  fi
done

# Replace port values in config.toml (anchored to 'port = ' or known config patterns)
CONFIG_TOML="$TARGET_DIR/supabase/config.toml"
sedi \
  -e "s/shadow_port = 54320/shadow_port = $(( 54320 + OFFSET ))/" \
  -e "s/port = 54321/port = $(( 54321 + OFFSET ))/g" \
  -e "s/port = 54322/port = $(( 54322 + OFFSET ))/" \
  -e "s/port = 54323/port = $(( 54323 + OFFSET ))/" \
  -e "s/port = 54324/port = $(( 54324 + OFFSET ))/" \
  -e "s/port = 54325/port = $(( 54325 + OFFSET ))/" \
  -e "s/port = 54326/port = $(( 54326 + OFFSET ))/" \
  -e "s/port = 54327/port = $(( 54327 + OFFSET ))/" \
  -e "s/port = 54329/port = $(( 54329 + OFFSET ))/" \
  -e "s/inspector_port = 8083/inspector_port = $(( 8083 + OFFSET ))/" \
  "$CONFIG_TOML"

# Update auth.site_url and additional_redirect_urls from 3000 to project port
sedi -e "s|127.0.0.1:3000|127.0.0.1:${DEV_PORT}|g" \
     -e "s|localhost:3000|localhost:${DEV_PORT}|g" "$CONFIG_TOML"

# Update DEV_PORT default and package filter in dev-start.sh
sedi "s/DEV_PORT:-3000/DEV_PORT:-${DEV_PORT}/" "$TARGET_DIR/scripts/dev-start.sh"
sedi "s/@pareto\/web/@${PROJECT_NAME}\/web/g" "$TARGET_DIR/scripts/dev-start.sh"

# Update .env.local.example with correct ports
if [ -f "$TARGET_DIR/.env.local.example" ]; then
  sedi \
    -e "s|localhost:3000|localhost:${DEV_PORT}|g" \
    -e "s|127.0.0.1:54321|127.0.0.1:$(( 54321 + OFFSET ))|g" \
    "$TARGET_DIR/.env.local.example"
fi
# Same for monorepo layout
if [ -f "$TARGET_DIR/apps/web/.env.example" ]; then
  sedi \
    -e "s|localhost:3000|localhost:${DEV_PORT}|g" \
    -e "s|127.0.0.1:54321|127.0.0.1:$(( 54321 + OFFSET ))|g" \
    "$TARGET_DIR/apps/web/.env.example"
fi

API_PORT=$(( 54321 + OFFSET ))
DB_PORT=$(( 54322 + OFFSET ))
STUDIO_PORT=$(( 54323 + OFFSET ))

echo "  Supabase API:  127.0.0.1:${API_PORT}"
echo "  Supabase DB:   127.0.0.1:${DB_PORT}"
echo "  Studio:        127.0.0.1:${STUDIO_PORT}"
echo "  Next.js:       localhost:${DEV_PORT}"
echo "Port assignment complete."

# Step 3: Squash migrations (optional)
if $SQUASH_MIGRATIONS; then
  echo ""
  echo "=== Step 3: Squashing migrations ==="

  # Check if pareto Supabase is running
  PARETO_RUNNING=false
  if cd "$PARETO_DIR" && supabase status >/dev/null 2>&1; then
    PARETO_RUNNING=true
  fi

  if ! $PARETO_RUNNING; then
    echo "Starting pareto Supabase for schema dump..."
    cd "$PARETO_DIR"
    supabase start >/dev/null 2>&1
    supabase db reset >/dev/null 2>&1
  fi

  # Generate dump
  cd "$PARETO_DIR"
  DUMP_FILE=$(mktemp)
  supabase db dump --local --schema public > "$DUMP_FILE" 2>/dev/null

  # Stop pareto Supabase to free ports
  echo "Stopping pareto Supabase..."
  cd "$PARETO_DIR"
  supabase stop >/dev/null 2>&1

  # Count original migrations
  ORIG_COUNT=$(ls "$TARGET_DIR/supabase/migrations/"*.sql 2>/dev/null | wc -l | tr -d ' ')

  # Capture cross-schema hardening BEFORE clearing (ADR-0096). The `--schema public`
  # dump above OMITS policies on the `realtime` schema (realtime.messages topic ACLs),
  # so private Realtime channels would silently lose authorization in a squashed fork.
  # The post-squash hardening migration(s) re-apply those policies + REVOKEs and are
  # written to be idempotent on a public-only base (exactly the squashed state), so we
  # carry them forward verbatim as the final migration.
  # Carry forward ONLY pure cross-schema hardening: a migration that defines
  # realtime.messages policies but does NOT (re)create public tables/functions
  # (those are already in the dump). This selects the idempotent post-squash
  # hardening migration and excludes the full baseline (which would duplicate
  # the public schema and break db reset with "already exists").
  HARDENING_CARRY=$(mktemp)
  for m in $(ls "$TARGET_DIR/supabase/migrations/"*.sql 2>/dev/null | sort); do
    if grep -qiE 'realtime"?\."?messages' "$m" && ! grep -qiE '^[[:space:]]*CREATE (OR REPLACE )?(TABLE|FUNCTION)' "$m"; then
      echo "" >> "$HARDENING_CARRY"
      echo "-- carried forward from $(basename "$m")" >> "$HARDENING_CARRY"
      cat "$m" >> "$HARDENING_CARRY"
    fi
  done

  # Clear target migrations
  rm -f "$TARGET_DIR/supabase/migrations/"*.sql

  # Split dump into 3 migrations
  # We use awk to split by section markers in the pg_dump output
  BASE_EPOCH=$(date -u +%s)
  if date -u -r 0 +%s >/dev/null 2>&1; then
    # macOS BSD date
    TS1=$(date -u -r "$BASE_EPOCH" +%Y%m%d%H%M%S)
    TS2=$(date -u -r "$(( BASE_EPOCH + 1 ))" +%Y%m%d%H%M%S)
    TS3=$(date -u -r "$(( BASE_EPOCH + 2 ))" +%Y%m%d%H%M%S)
    TS4=$(date -u -r "$(( BASE_EPOCH + 3 ))" +%Y%m%d%H%M%S)
  else
    # GNU date
    TS1=$(date -u -d "@$BASE_EPOCH" +%Y%m%d%H%M%S)
    TS2=$(date -u -d "@$(( BASE_EPOCH + 1 ))" +%Y%m%d%H%M%S)
    TS3=$(date -u -d "@$(( BASE_EPOCH + 2 ))" +%Y%m%d%H%M%S)
    TS4=$(date -u -d "@$(( BASE_EPOCH + 3 ))" +%Y%m%d%H%M%S)
  fi

  # Migration 1: Extensions + Functions (everything before CREATE TABLE)
  cat > "$TARGET_DIR/supabase/migrations/${TS1}_extensions_and_functions.sql" << 'SQLEOF'
-- =============================================================================
-- Migration 1/3: Extensions and Functions
-- Squashed from pareto. Extensions, helper functions, RPCs.
-- =============================================================================

SQLEOF

  # Extract extensions from pareto initial migration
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

  # Split the function section into kept vs deferred blocks.
  # "deferred" = function that declares a table composite rowtype in its body
  # (DECLARE v public.<table>;). pg_dump does not track that dependency and
  # emits the function before CREATE TABLE. We relocate such blocks to the end
  # of Migration 2 (after the tables exist).
  #
  # FUNC_SECTION is ONLY the pre-first-CREATE-TABLE slice of the dump. Functions
  # pg_dump emits AFTER the first table (e.g. those with RETURNS "public"."<table>",
  # whose dependency pg_dump DOES track) never reach this splitter; they fall into
  # Migration 2's range below, already correctly ordered after their tables.
  FUNC_SECTION=$(mktemp)
  FUNC_KEEP=$(mktemp)
  FUNC_DEFER=$(mktemp)

  # Single pass (NOT `awk ... | awk '/CREATE TABLE/{exit}'`): under `set -o pipefail`
  # the downstream awk's early exit closes the pipe, SIGPIPEs the still-writing upstream
  # awk (exit 141), and aborts the squash nondeterministically. One awk over the file has
  # no pipe to break. Extracts from the first CREATE FUNCTION to (not incl.) the next CREATE TABLE.
  awk '
    /^CREATE TABLE/ { if (in_funcs) exit }
    /^CREATE OR REPLACE FUNCTION/ { in_funcs = 1 }
    in_funcs { print }
  ' "$DUMP_FILE" > "$FUNC_SECTION"

  awk -v keep="$FUNC_KEEP" -v defer="$FUNC_DEFER" '
    function flush_block(   i) {
      out = (blk_defer ? defer : keep)
      for (i = 0; i < n; i++) print buf[i] > out
    }
    BEGIN { n = 0; have_block = 0; blk_defer = 0 }
    /^CREATE OR REPLACE FUNCTION/ {
      if (have_block) flush_block()
      n = 0; blk_defer = 0; have_block = 1
    }
    {
      if ($0 ~ /^[[:space:]]*[A-Za-z_][A-Za-z0-9_]*[[:space:]]+public\.[A-Za-z_][A-Za-z0-9_]*[[:space:]]*(%ROWTYPE)?[[:space:]]*;[[:space:]]*$/) {
        kw = $1
        if (kw !~ /^(SELECT|INSERT|UPDATE|DELETE|FROM|PERFORM|RETURN|RETURNS|EXECUTE|GET|RAISE|IF|FOR|WHILE|LOOP|OPEN|CLOSE|FETCH|END|BEGIN|DECLARE|WITH|VALUES|SET|CALL|DROP|CREATE|ALTER|GRANT|REVOKE|COMMENT|ON|AND|OR|NOT|CASE|WHEN|THEN|ELSE|NULL)$/) {
          blk_defer = 1
        }
      }
      buf[n++] = $0
    }
    END { if (have_block) flush_block() }
  ' "$FUNC_SECTION"

  cat "$FUNC_KEEP" >> "$TARGET_DIR/supabase/migrations/${TS1}_extensions_and_functions.sql"

  # Migration 2: Tables, indexes, triggers, FKs
  awk '/^CREATE TABLE/,/^ALTER TABLE.*ENABLE ROW LEVEL/{if(/^ALTER TABLE.*ENABLE ROW LEVEL/) exit; print}' "$DUMP_FILE" \
    > "$TARGET_DIR/supabase/migrations/${TS2}_core_schema.sql"

  # Add header
  sedi '1i\
-- =============================================================================\
-- Migration 2/3: Core Schema\
-- Squashed from pareto. Tables, indexes, triggers, foreign keys.\
-- =============================================================================\
' "$TARGET_DIR/supabase/migrations/${TS2}_core_schema.sql"

  # Add auth trigger
  cat >> "$TARGET_DIR/supabase/migrations/${TS2}_core_schema.sql" << 'SQLEOF'

-- Auth trigger: auto-create profile on signup
CREATE OR REPLACE TRIGGER "on_auth_user_created"
  AFTER INSERT ON "auth"."users"
  FOR EACH ROW EXECUTE FUNCTION "public"."auto_create_profile"();
SQLEOF

  # Relocated RPCs: functions whose ONLY table dep is a body rowtype DECLARE were
  # misordered by pg_dump into the functions section (before CREATE TABLE). The
  # tables now exist above in this migration; callees (is_admin, log_audit_event,
  # etc.) live in Migration 1, already applied. Safe to append here.
  if [ -s "$FUNC_DEFER" ]; then
    # Invariant guard: a deferred function MUST NOT back a trigger. Appending it
    # after the auth-trigger heredoc (and any CREATE TRIGGER in Migration 2) would
    # break "CREATE TRIGGER ... EXECUTE FUNCTION" with "function does not exist".
    # Holds for the current schema; fail loudly so a future fork that adds a
    # rowtype-declaring trigger function sees the misorder here, not as a cryptic
    # db-reset failure on first dev:start.
    deferred_fns=$(grep -oE '^CREATE OR REPLACE FUNCTION "public"\."[a-z_]+"' "$FUNC_DEFER" \
      | sed -E 's/.*"public"\."([a-z_]+)".*/\1/')
    for fn in $deferred_fns; do
      if grep -qE "EXECUTE FUNCTION \"public\"\.\"${fn}\"" "$DUMP_FILE"; then
        echo "ERROR: deferred function public.${fn} backs a trigger but was relocated" >&2
        echo "after CREATE TRIGGER. A trigger-backing function must not declare a table" >&2
        echo "rowtype in its body. Aborting squash." >&2
        rm -f "$FUNC_SECTION" "$FUNC_KEEP" "$FUNC_DEFER"
        exit 1
      fi
    done

    relocated_count=$(grep -c '^CREATE OR REPLACE FUNCTION' "$FUNC_DEFER" || true)
    {
      echo ""
      echo "-- ============================================================================="
      echo "-- Relocated RPCs: declare a table rowtype in their body (DECLARE v public.<t>;)."
      echo "-- pg_dump emits these before CREATE TABLE; moved here so the tables exist first."
      echo "-- ============================================================================="
      cat "$FUNC_DEFER"
    } >> "$TARGET_DIR/supabase/migrations/${TS2}_core_schema.sql"
    echo "Relocated ${relocated_count} body-rowtype RPC(s) to Migration 2."
  fi

  rm -f "$FUNC_SECTION" "$FUNC_KEEP" "$FUNC_DEFER"

  # Migration 3: RLS, policies, grants
  awk '/^ALTER TABLE.*ENABLE ROW LEVEL/,0' "$DUMP_FILE" \
    > "$TARGET_DIR/supabase/migrations/${TS3}_rls_and_grants.sql"

  sedi '1i\
-- =============================================================================\
-- Migration 3/3: RLS, Policies, and Grants\
-- Squashed from pareto. Row-level security, policies, role grants.\
-- =============================================================================\
' "$TARGET_DIR/supabase/migrations/${TS3}_rls_and_grants.sql"

  # Add realtime publication if not present
  if ! grep -q "supabase_realtime" "$TARGET_DIR/supabase/migrations/${TS3}_rls_and_grants.sql"; then
    echo "" >> "$TARGET_DIR/supabase/migrations/${TS3}_rls_and_grants.sql"
    echo 'ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;' >> "$TARGET_DIR/supabase/migrations/${TS3}_rls_and_grants.sql"
  fi

  # Migration 4: cross-schema hardening carried forward (realtime.messages topic
  # policies + REVOKEs the public dump cannot capture). See ADR-0096.
  if [ -s "$HARDENING_CARRY" ]; then
    {
      echo "-- ============================================================================="
      echo "-- Migration 4/4: Cross-schema hardening (carried forward)"
      echo "-- realtime.messages topic policies + REVOKEs. NOT in the --schema public dump;"
      echo "-- without this a squashed fork loses Realtime authorization. See ADR-0096."
      echo "-- ============================================================================="
      cat "$HARDENING_CARRY"
    } > "$TARGET_DIR/supabase/migrations/${TS4}_cross_schema_hardening.sql"
    echo "Carried forward cross-schema hardening into ${TS4}_cross_schema_hardening.sql."
  fi
  rm -f "$HARDENING_CARRY"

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
git commit -m "chore: initial setup from pareto" >/dev/null 2>&1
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
echo "Ports assigned (slot $SLOT):"
echo "  Supabase API: 127.0.0.1:${API_PORT}"
echo "  Supabase DB:  127.0.0.1:${DB_PORT}"
echo "  Studio:       127.0.0.1:${STUDIO_PORT}"
echo "  Next.js:      localhost:${DEV_PORT}"
echo ""
echo "Next steps:"
echo "  cd $TARGET_DIR"
echo "  pnpm install"
echo "  supabase start"
echo "  supabase db reset"
echo "  pnpm dev:start"
echo ""
echo "Then customize:"
echo "  1. CLAUDE.md (fill in <FILL_IN> placeholders: project purpose, routes, PM tool)"
echo "  2. .claude/rules/supabase-project.md (fill in preview/prod Supabase refs)"
echo "  3. Email provider (if not using Resend)"
echo "  4. Domain schema (your project's tables)"
echo "  5. Supabase remote + Vercel + domain"
