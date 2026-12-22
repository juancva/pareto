#!/usr/bin/env bash
set -euo pipefail

if sed --version 2>/dev/null | grep -q GNU; then
  sedi() { sed -i "$@"; }
else
  sedi() { sed -i '' "$@"; }
fi

PARETO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
PROJECT_NAME="${1:-}"
CREATE_GITHUB=true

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

rsync -a --exclude-from="$PARETO_DIR/.templateignore" \
  "$PARETO_DIR/" "$TARGET_DIR/"

echo "Copied $(find "$TARGET_DIR" -type f | wc -l | tr -d ' ') files."

echo ""
echo "=== Step 2: Cleaning pareto-specific content ==="

: > "$TARGET_DIR/MEMORY.md"

if [[ -f "$TARGET_DIR/CLAUDE.md.template" ]]; then
  mv "$TARGET_DIR/CLAUDE.md.template" "$TARGET_DIR/CLAUDE.md"
  echo "Created CLAUDE.md from template."
fi

rm -rf "$TARGET_DIR/dogfood-output"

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

MAX_API_PORT=54321
for toml in "$HOME/code/"*/supabase/config.toml; do
  [ -f "$toml" ] || continue
  [[ "$toml" == *"/pareto/"* ]] && continue
  [[ "$toml" == *"/$PROJECT_NAME/"* ]] && continue
  PORT_VAL=$(grep -A5 '^\[api\]' "$toml" 2>/dev/null | grep -E '^\s*port\s*=' | head -1 | grep -oE '[0-9]+' || true)
  if [ -n "$PORT_VAL" ] && [ "$PORT_VAL" -gt "$MAX_API_PORT" ]; then
    MAX_API_PORT=$PORT_VAL
  fi
done

SLOT=$(( (MAX_API_PORT - 54321) / 10 + 1 ))
OFFSET=$(( SLOT * 10 ))
DEV_PORT=$(( 3000 + SLOT ))

echo "  Port slot: $SLOT (offset +$OFFSET)"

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

sedi -e "s|127.0.0.1:3000|127.0.0.1:${DEV_PORT}|g" \
     -e "s|localhost:3000|localhost:${DEV_PORT}|g" "$CONFIG_TOML"

sedi "s/DEV_PORT_DEFAULT=\$((3000 +/DEV_PORT_DEFAULT=\$((${DEV_PORT} +/" "$TARGET_DIR/scripts/dev-start.sh"
grep -q "DEV_PORT_DEFAULT=\$((${DEV_PORT} +" "$TARGET_DIR/scripts/dev-start.sh" || {
  echo "ERROR: could not set the dev port in scripts/dev-start.sh. Aborting."
  exit 1
}

if [ -f "$TARGET_DIR/.env.local.example" ]; then
  sedi \
    -e "s|localhost:3000|localhost:${DEV_PORT}|g" \
    -e "s|127.0.0.1:54321|127.0.0.1:$(( 54321 + OFFSET ))|g" \
    "$TARGET_DIR/.env.local.example"
fi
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
  echo "=== Step 4: Skipping GitHub (--no-github) ==="
  git checkout -b dev >/dev/null 2>&1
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
