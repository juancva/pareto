#!/usr/bin/env bash
set -euo pipefail

if [[ "$(sed --version 2>/dev/null)" == *GNU* ]]; then
  sedi() { sed -i "$@"; }
else
  sedi() { sed -i '' "$@"; }
fi

PARETO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
# shellcheck source=scripts/local-ports.sh
source "$PARETO_DIR/scripts/local-ports.sh"
PROJECT_NAME="${1:-}"
CREATE_GITHUB=true
IS_NEW_REPO=false

shift || true
for arg in "$@"; do
  case "$arg" in
    --no-github) CREATE_GITHUB=false ;;
    *) echo "Unknown flag: $arg"; exit 1 ;;
  esac
done

if [[ -z "$PROJECT_NAME" ]]; then
  echo "Usage: ./scripts/create-project.sh <project-name> [--no-github]"
  echo ""
  echo "Flags:"
  echo "  --no-github   Skip GitHub repo creation"
  exit 1
fi

assert_project_id_is_kept_by_supabase "project name" "$PROJECT_NAME"

TARGET_DIR="$HOME/code/$PROJECT_NAME"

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

echo ""
echo "=== Step 1: Copying pareto to $TARGET_DIR ==="
mkdir -p "$TARGET_DIR"

COMMITTED_FILES="$(mktemp -d)"
trap 'rm -rf "$COMMITTED_FILES"' EXIT
git -C "$PARETO_DIR" archive HEAD | tar -x -C "$COMMITTED_FILES"
rsync -a --exclude-from="$PARETO_DIR/.templateignore" \
  "$COMMITTED_FILES/" "$TARGET_DIR/"

echo "Copied $(find "$TARGET_DIR" -type f | wc -l | tr -d ' ') files."

echo ""
echo "=== Step 2: Cleaning pareto-specific content ==="

if [[ -f "$TARGET_DIR/CLAUDE.md.template" ]]; then
  mv "$TARGET_DIR/CLAUDE.md.template" "$TARGET_DIR/CLAUDE.md"
  echo "Created CLAUDE.md from template."
fi

rm -rf "$TARGET_DIR/dogfood-output"

if command -v jq >/dev/null 2>&1; then
  tmp=$(mktemp)
  jq --arg name "$PROJECT_NAME" '.name = $name | .description = ""' "$TARGET_DIR/package.json" > "$tmp"
  mv "$tmp" "$TARGET_DIR/package.json"
  echo "Updated package.json name to '$PROJECT_NAME'."
else
  echo "WARNING: jq not found. Update package.json name manually."
fi

if [[ -f "$TARGET_DIR/supabase/config.toml" ]]; then
  sedi "s/project_id = \"pareto\"/project_id = \"$PROJECT_NAME\"/" "$TARGET_DIR/supabase/config.toml"
  echo "Updated supabase/config.toml project_id to '$PROJECT_NAME'."
fi

echo "Cleanup complete."

echo ""
echo "=== Step 2.5: Assigning unique ports ==="

CONFIG_TOML="$TARGET_DIR/supabase/config.toml"
TEMPLATE_API_PORT=$(config_port "$CONFIG_TOML" api port)
TEMPLATE_DEV_PORT=$(config_app_port "$CONFIG_TOML")
TEMPLATE_INSPECTOR_PORT=$(config_port "$CONFIG_TOML" edge_runtime inspector_port)

MAX_API_PORT=$TEMPLATE_API_PORT
USED_RANGES=""

worktree_ranges() {
  local app_port
  app_port=$(config_app_port "$1")
  sed -nE 's/^[[:space:]]*[a-z0-9_]*port[[:space:]]*=[[:space:]]*([0-9]+).*/\1/p' "$1" | awk '{ print $1, $1 + 90 }'
  if [ -n "$app_port" ]; then echo "$app_port $((app_port + 9))"; fi
}

for toml in "$HOME/code/"*/supabase/config.toml; do
  [ -f "$toml" ] || continue
  [[ "$toml" == *"/pareto/"* ]] && continue
  [[ "$toml" == *"/$PROJECT_NAME/"* ]] && continue
  PORT_VAL=$(config_port "$toml" api port)
  if [ -n "$PORT_VAL" ] && [ "$PORT_VAL" -gt "$MAX_API_PORT" ]; then
    MAX_API_PORT=$PORT_VAL
  fi
  USED_RANGES+=$(worktree_ranges "$toml")$'\n'
done

is_block_taken() {
  awk -v api=$((TEMPLATE_API_PORT + $1 * 100)) \
    -v inspector=$((TEMPLATE_INSPECTOR_PORT + $1 * 100)) \
    -v app=$((TEMPLATE_DEV_PORT + $1 * 10)) '
    function overlaps(first, last) { return NF && $1 <= last && $2 >= first }
    overlaps(api - 1, api + 98) || overlaps(inspector, inspector + 90) || overlaps(app, app + 9) { taken = 1 }
    END { exit !taken }' <<< "$USED_RANGES"
}

BLOCK=$(( (MAX_API_PORT - TEMPLATE_API_PORT + 99) / 100 + 1 ))
while is_block_taken "$BLOCK"; do
  BLOCK=$((BLOCK + 1))
done
if [ $((TEMPLATE_API_PORT + BLOCK * 100 + 98)) -gt 65535 ]; then
  echo "ERROR: The next free block of ports would pass port 65535. The highest API port under ~/code is $MAX_API_PORT: lower it in that project, delete $TARGET_DIR and try again." >&2
  exit 1
fi
SLOT=$((BLOCK * 10))

echo "  Port block: $BLOCK (offset +$(( SLOT * 10 )), with room for worktree slots 0-9)"

shift_config_ports "$CONFIG_TOML" "$SLOT"
API_PORT=$(config_port "$CONFIG_TOML" api port)
DB_PORT=$(config_port "$CONFIG_TOML" db port)
STUDIO_PORT=$(config_port "$CONFIG_TOML" studio port)
DEV_PORT=$(config_app_port "$CONFIG_TOML")

for env_example in apps/web/.env.example supabase/functions/.env.example; do
  sedi \
    -e "s|localhost:${TEMPLATE_DEV_PORT}|localhost:${DEV_PORT}|g" \
    -e "s|127.0.0.1:${TEMPLATE_API_PORT}|127.0.0.1:${API_PORT}|g" \
    "$TARGET_DIR/$env_example"
done

echo "  Supabase API:  127.0.0.1:${API_PORT}"
echo "  Supabase DB:   127.0.0.1:${DB_PORT}"
echo "  Studio:        127.0.0.1:${STUDIO_PORT}"
echo "  Next.js:       localhost:${DEV_PORT}"
echo "Port assignment complete."

echo ""
echo "=== Step 3: Initializing git ==="
cd "$TARGET_DIR"
git init -b main >/dev/null 2>&1
git add .
git commit -m "chore: initial setup from pareto" >/dev/null 2>&1
echo "Created initial commit on main."

if $CREATE_GITHUB; then
  echo ""
  echo "=== Step 4: Creating GitHub repo ==="
  if gh repo create "$PROJECT_NAME" --private --source=. --push 2>/dev/null; then
    IS_NEW_REPO=true
  else
    echo "Repo may already exist. Connecting..."
    GH_USER=$(gh api user --jq '.login')
    git remote add origin "https://github.com/$GH_USER/$PROJECT_NAME.git" 2>/dev/null || \
      git remote set-url origin "https://github.com/$GH_USER/$PROJECT_NAME.git"
    git push -u origin main
  fi
  git checkout -b dev >/dev/null 2>&1
  git push -u origin dev 2>/dev/null
  echo "Pushed main + dev branches."
else
  echo ""
  echo "=== Step 4: Skipping GitHub (--no-github) ==="
  git checkout -b dev >/dev/null 2>&1
fi

echo ""
echo "=== Step 5: Opening the issue \"Before the first deploy\" ==="
if ! $IS_NEW_REPO || ! bash scripts/open-first-deploy-issue.sh; then
  echo "Not opened. To open it once the project has its GitHub repo:"
  echo "  cd $TARGET_DIR && bash scripts/open-first-deploy-issue.sh"
fi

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
echo "  pnpm dev:start   # creates local secrets, starts Supabase and Next.js"
echo ""
echo "Then customize:"
echo "  1. CLAUDE.md (fill in <FILL_IN> placeholders: project purpose, routes, PM tool)"
echo "  2. .claude/rules/supabase-project.md (fill in preview/prod Supabase refs)"
echo "  3. Email provider (if not using Resend)"
echo "  4. Domain schema (your project's tables)"
echo "  5. Supabase remote + Vercel + domain"
