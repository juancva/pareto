#!/usr/bin/env bash
set -euo pipefail

if [[ "$(sed --version 2>/dev/null)" == *GNU* ]]; then
  sedi() { sed -i "$@"; }
else
  sedi() { sed -i '' "$@"; }
fi

fail() {
  echo "ERROR: $1" >&2
  exit 1
}

PARETO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
# shellcheck source=scripts/local-ports.sh
source "$PARETO_DIR/scripts/local-ports.sh"
PROJECT_NAME="${1:-}"
CREATE_GITHUB=true
ANY_BRANCH=false
OWNER=""

shift || true
for arg in "$@"; do
  case "$arg" in
    --owner=*) OWNER=${arg#*=}
      [[ "$OWNER" =~ ^[a-zA-Z0-9][a-zA-Z0-9-]*$ ]] || fail "Invalid GitHub owner" ;;
    --no-github) CREATE_GITHUB=false ;;
    --any-branch) ANY_BRANCH=true ;;
    *) fail "Unknown flag: $arg" ;;
  esac
done

if [[ -z "$PROJECT_NAME" ]]; then
  echo "Usage: ./scripts/create-project.sh <project-name> [--owner=ACCOUNT | --no-github] [--any-branch]" >&2
  exit 1
fi

assert_project_id_is_kept_by_supabase "project name" "$PROJECT_NAME"
if [[ "$PROJECT_NAME" =~ -[1-9]$ ]]; then
  fail "The project name \"$PROJECT_NAME\" ends in -1 to -9, which names the database of a worktree of \"${PROJECT_NAME%-*}\". Choose another name."
fi

if ! $CREATE_GITHUB && [[ -n "$OWNER" ]]; then fail "Choose either --owner or --no-github"; fi
REPO="${OWNER:+$OWNER/}$PROJECT_NAME"
TARGET_DIR="$HOME/code/$PROJECT_NAME"

echo "=== Pre-flight checks ==="

if [[ -d "$TARGET_DIR" ]] && [[ "$(ls -A "$TARGET_DIR" 2>/dev/null)" ]]; then
  fail "$TARGET_DIR exists and is not empty."
fi

for toml in "$PARETO_DIR/supabase/config.toml" "$HOME/code/"*/supabase/config.toml; do
  [ -f "$toml" ] || continue
  USED_ID=$(config_project_id "$toml")
  if [[ "$USED_ID" == "$PROJECT_NAME" || "$USED_ID" == "$PROJECT_NAME"-[1-9] ]]; then
    fail "$toml has the project_id \"$USED_ID\", so $PROJECT_NAME would share its database. Choose another name."
  fi
done

BRANCH=$(git -C "$PARETO_DIR" rev-parse --abbrev-ref HEAD)
if [[ "$BRANCH" != "main" ]] && ! $ANY_BRANCH; then
  fail "The template is on $BRANCH, not on main. Run git checkout main in $PARETO_DIR, or pass --any-branch to copy $BRANCH."
fi

command -v jq >/dev/null 2>&1 || fail "jq not found"
git -C / -c user.useConfigOnly=true var GIT_COMMITTER_IDENT >/dev/null 2>&1 ||
  fail "git does not know who commits. Run git config --global user.name <name> and git config --global user.email <email>."

if $CREATE_GITHUB; then
  command -v gh >/dev/null 2>&1 || fail "GitHub CLI not found"
  gh auth status >/dev/null 2>&1 || fail "GitHub CLI not authenticated"
  if gh repo view "$REPO" >/dev/null 2>&1; then
    fail "You already have a GitHub repo named $PROJECT_NAME. Choose another name, or pass --no-github."
  fi
fi

echo "All checks passed."

echo ""
echo "=== Step 1: Copying pareto to $TARGET_DIR ==="
echo "From $BRANCH at $(git -C "$PARETO_DIR" log -1 --format='%h (%s)')"
mkdir -p "$TARGET_DIR"
git -C "$PARETO_DIR" archive HEAD | tar -x -C "$TARGET_DIR"

echo "Copied $(find "$TARGET_DIR" -type f | wc -l | tr -d ' ') files."

echo ""
echo "=== Step 2: Giving the project its own name and purpose ==="

git -C "$PARETO_DIR" show HEAD:CLAUDE.md | awk '
  /^## / { in_purpose = ($0 == "## Purpose") }
  $0 == "## Purpose" {
    print "## Purpose\n\n<FILL_IN: in one or two sentences, what this app does and who it serves>\n"
  }
  !in_purpose
' > "$TARGET_DIR/CLAUDE.md"

cat > "$TARGET_DIR/README.md" <<README
# $PROJECT_NAME

- Prerequisites, commands and test users: [docs/operations-sop/local-setup.md](docs/operations-sop/local-setup.md)
- From new project to first deploy: [docs/fork-guide.md](docs/fork-guide.md)
README

git -C "$PARETO_DIR" show HEAD:package.json |
  jq --arg name "$PROJECT_NAME" '.name = $name | .description = ""' > "$TARGET_DIR/package.json"

CONFIG_TOML="$TARGET_DIR/supabase/config.toml"
sedi "s/project_id = \"pareto\"/project_id = \"$PROJECT_NAME\"/" "$CONFIG_TOML"

echo ""
echo "=== Step 3: Assigning unique ports ==="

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
  fail "The next free block of ports would pass port 65535. The highest API port under ~/code is $MAX_API_PORT: lower it in that project, delete $TARGET_DIR and try again."
fi

shift_config_ports "$CONFIG_TOML" "$((BLOCK * 10))"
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

echo ""
echo "=== Step 4: Creating the git repo ==="
cd "$TARGET_DIR"
git init -q --template= -b main
git -c core.excludesFile=/dev/null add .
MISSED=$(git ls-files --others)
if [[ -n "$MISSED" ]]; then
  fail "The .gitignore of the template leaves out files that it tracks, so they are not in the first commit. Fix it there, delete $TARGET_DIR and run this script again:
$MISSED"
fi
git commit -q -m "chore: initial setup from pareto"

if $CREATE_GITHUB; then
  if ! gh repo create "$REPO" --private --source=. --push; then
    gh repo view "$REPO" >/dev/null 2>&1 &&
      fail "The GitHub repo exists but is empty. Fix the error above, then in $TARGET_DIR run: git push -u origin main && git checkout -b dev && git push -u origin dev && git push origin dev:staging && bash scripts/setup-security.sh && bash scripts/open-first-deploy-issue.sh"
    fail "$TARGET_DIR has no GitHub repo. Fix the error above, delete that folder and run this script again."
  fi
  git checkout -q -b dev
  git push -q -u origin dev
  git push -q origin dev:staging
  if [[ -t 0 && -t 1 ]]; then
    bash scripts/setup-security.sh || echo "Security setup incomplete. Retry with bash scripts/setup-security.sh." >&2
  else
    echo "Security setup pending. Run bash scripts/setup-security.sh with the project owner."
  fi
  if ! bash scripts/open-first-deploy-issue.sh; then
    echo "The issue \"Before the first deploy\" is not open. To open it:"
    echo "  cd $TARGET_DIR && bash scripts/open-first-deploy-issue.sh"
  fi
else
  git checkout -q -b dev
  echo "The project has no GitHub repo. To publish it, protect it and open the issue \"Before the first deploy\":"
  echo "  cd $TARGET_DIR && gh repo create $PROJECT_NAME --private --source=. && git push -u origin main && git push -u origin dev && git push origin dev:staging && bash scripts/setup-security.sh && bash scripts/open-first-deploy-issue.sh"
fi

echo ""
echo "=== Done! ==="
echo ""
echo "Project created at: $TARGET_DIR"
echo ""
echo "Ports, with room for worktree slots 0-9:"
echo "  Supabase API: 127.0.0.1:${API_PORT}"
echo "  Supabase DB:  127.0.0.1:${DB_PORT}"
echo "  Studio:       127.0.0.1:${STUDIO_PORT}"
echo "  Next.js:      localhost:${DEV_PORT}"
echo ""
echo "Next:"
echo "  cd $TARGET_DIR"
echo "  pnpm install"
echo "  pnpm dev:start   # creates local secrets, starts Supabase and Next.js"
echo ""
echo "Then follow docs/fork-guide.md inside the project, or ask your agent for the skill make-it-yours."
