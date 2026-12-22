#!/bin/bash

set -eo pipefail

if sed --version 2>/dev/null | grep -q GNU; then
  sedi() { sed -i "$@"; }
else
  sedi() { sed -i '' "$@"; }
fi

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

is_valid_slot() { [[ "$1" =~ ^[0-9]$ ]]; }

slot_in_use_by_other() {
  local slot="$1"
  local our_target="supabase_db_pareto-${slot}"
  [ "$slot" = "0" ] && our_target="supabase_db_pareto"

  if docker ps --format '{{.Names}}' 2>/dev/null | grep -qx "$our_target"; then
    return 1
  fi

  local p
  for p in $((54321 + slot * 10)) $((54322 + slot * 10)) $((54320 + slot * 10)) \
           $((54323 + slot * 10)) $((54324 + slot * 10)) $((54327 + slot * 10)) \
           $((54329 + slot * 10)) $((8083  + slot * 10)); do
    if lsof -ti:"${p}" >/dev/null 2>&1; then
      return 0
    fi
  done
  return 1
}

slot_pinned_by_sibling_worktree() {
  local slot="$1" wt my_root
  my_root=$(git rev-parse --show-toplevel 2>/dev/null || pwd)
  while IFS= read -r wt; do
    [ -z "$wt" ] && continue
    [ "$wt" = "$my_root" ] && continue
    if [ -f "$wt/supabase/config.toml" ] && \
       head -1 "$wt/supabase/config.toml" 2>/dev/null | grep -qF "WORKTREE_SLOT=${slot}"; then
      return 0
    fi
  done < <(git worktree list --porcelain 2>/dev/null | awk '/^worktree /{print $2}')
  return 1
}

is_under_trees_convention() {
  [ "$(basename "$(dirname "$1")")" = "trees" ]
}

candidate_slot_from_path() {
  local root basename_root
  root=$(git rev-parse --show-toplevel 2>/dev/null || pwd)
  basename_root=$(basename "$root")

  if ! is_under_trees_convention "$root"; then
    echo "0"
    return
  fi

  local phase_num
  phase_num=$(echo "$basename_root" | grep -oE '^phase-[0-9]+' | grep -oE '[0-9]+' | head -1 || true)
  if [ -n "$phase_num" ] && [ "$phase_num" -gt 0 ]; then
    echo "$((phase_num % 10))"
    return
  fi

  local trailing_num
  trailing_num=$(echo "$basename_root" | grep -oE '[0-9]+$' || true)
  if [ -n "$trailing_num" ] && [ "$trailing_num" -gt 0 ]; then
    echo "$((trailing_num % 10))"
    return
  fi

  local hash_slot
  hash_slot=$(printf '%s' "$basename_root" | shasum 2>/dev/null | cut -c1-7 || true)
  if [[ ! "$hash_slot" =~ ^[0-9a-f]{7}$ ]]; then
    hash_slot="0000001"
  fi
  echo "$(( (0x${hash_slot} % 9) + 1 ))"
}

detect_worktree_slot() {
  if [ -n "${SUPABASE_WORKTREE_SLOT:-}" ]; then
    if ! is_valid_slot "$SUPABASE_WORKTREE_SLOT"; then
      echo -e "${RED}SUPABASE_WORKTREE_SLOT=${SUPABASE_WORKTREE_SLOT} is invalid: must be a single digit 0-9.${NC}" >&2
      exit 1
    fi
    echo "$SUPABASE_WORKTREE_SLOT"
    return
  fi

  if [ -f supabase/config.toml ]; then
    local existing
    existing=$(head -1 supabase/config.toml 2>/dev/null | grep -oE 'WORKTREE_SLOT=[0-9]+' | grep -oE '[0-9]+' || true)
    if [ -n "$existing" ]; then
      echo "$existing"
      return
    fi
  fi

  local candidate
  candidate=$(candidate_slot_from_path)
  if [ "$candidate" = "0" ]; then
    echo "0"
    return
  fi

  local s i
  for i in $(seq 0 8); do
    s=$(( ((candidate - 1 + i) % 9) + 1 ))
    if ! slot_in_use_by_other "$s" && ! slot_pinned_by_sibling_worktree "$s"; then
      echo "$s"
      return
    fi
  done

  echo -e "${RED}All Supabase local slots 1-9 are occupied or pinned.${NC}" >&2
  echo -e "${YELLOW}Stop an unused worktree with: supabase stop --project-id pareto-N${NC}" >&2
  echo -e "${YELLOW}Or pin a free slot with: SUPABASE_WORKTREE_SLOT=N in apps/web/.env.local${NC}" >&2
  exit 1
}

WORKTREE_SLOT=$(detect_worktree_slot)
export SUPABASE_WORKTREE_SLOT="$WORKTREE_SLOT"

apply_slot_offset_to_config() {
  local slot="$1"
  local config="supabase/config.toml"
  local marker="# WORKTREE_SLOT=${slot} (managed by scripts/dev-start.sh, do NOT commit)"

  if [ ! -f "$config" ]; then
    return
  fi

  if head -1 "$config" 2>/dev/null | grep -qF "WORKTREE_SLOT=${slot}"; then
    return
  fi

  if head -1 "$config" 2>/dev/null | grep -q "^# WORKTREE_SLOT="; then
    echo -e "    ${RED}supabase/config.toml carries a different slot marker.${NC}"
    echo -e "    ${YELLOW}If you changed SUPABASE_WORKTREE_SLOT, restore config.toml first:${NC}"
    echo -e "    ${YELLOW}  git update-index --no-skip-worktree supabase/config.toml${NC}"
    echo -e "    ${YELLOW}  git checkout supabase/config.toml${NC}"
    echo -e "    ${YELLOW}then re-run pnpm dev:start to apply the new slot.${NC}"
    exit 1
  fi

  local offset=$((slot * 10))
  local base_api=54321 base_db=54322 base_shadow=54320 base_studio=54323
  local base_inbucket=54324 base_pooler=54329 base_analytics=54327
  local base_inspector=8083

  local tmp
  tmp=$(mktemp) || { echo -e "${RED}mktemp failed${NC}" >&2; exit 1; }
  trap 'rm -f "$tmp"' EXIT INT TERM

  printf '%s\n' "$marker" > "$tmp"
  cat "$config" >> "$tmp"

  sedi -E "/^\[api\]/,/^\[/ s/^port = ${base_api}$/port = $((base_api + offset))/" "$tmp"
  sedi -E "/^\[db\]/,/^\[/ s/^port = ${base_db}$/port = $((base_db + offset))/" "$tmp"
  sedi -E "/^\[db\]/,/^\[/ s/^shadow_port = ${base_shadow}$/shadow_port = $((base_shadow + offset))/" "$tmp"
  sedi -E "/^\[db.pooler\]/,/^\[/ s/^port = ${base_pooler}$/port = $((base_pooler + offset))/" "$tmp"
  sedi -E "/^\[studio\]/,/^\[/ s/^port = ${base_studio}$/port = $((base_studio + offset))/" "$tmp"
  sedi -E "/^\[local_smtp\]/,/^\[/ s/^port = ${base_inbucket}$/port = $((base_inbucket + offset))/" "$tmp"
  sedi -E "/^\[analytics\]/,/^\[/ s/^port = ${base_analytics}$/port = $((base_analytics + offset))/" "$tmp"
  sedi -E "/^\[edge_runtime\]/,/^\[/ s/^inspector_port = ${base_inspector}$/inspector_port = $((base_inspector + offset))/" "$tmp"
  sedi -E "s/^project_id = \"([^\"]+)\"$/project_id = \"\1-${slot}\"/" "$tmp"

  local out_of_range
  out_of_range=$(grep -nE '^[[:space:]]*(port|shadow_port|inspector_port) = [0-9]+' "$tmp" | \
    awk -F'= ' -v offset="$offset" '
      {
        port = $2 + 0
        if ((port >= 54320 + offset && port <= 54329 + offset) || port == 8083 + offset) { next }
        print
      }')
  if [ -n "$out_of_range" ]; then
    echo -e "    ${RED}post-rewrite assertion failed for slot ${slot}:${NC}" >&2
    echo "$out_of_range" >&2
    echo -e "    ${RED}A port line did not match any known base value.${NC}" >&2
    echo -e "    ${RED}The Supabase CLI may have added a section; update scripts/dev-start.sh.${NC}" >&2
    exit 1
  fi

  mv "$tmp" "$config"
  trap - EXIT INT TERM

  if ! git update-index --skip-worktree "$config" 2>/dev/null; then
    echo -e "    ${YELLOW}WARNING: git update-index --skip-worktree FAILED on $config.${NC}" >&2
    echo -e "    ${YELLOW}Avoid 'git add .' from this worktree, or run:${NC}" >&2
    echo -e "    ${YELLOW}  git checkout supabase/config.toml${NC}" >&2
    echo -e "    ${YELLOW}before committing.${NC}" >&2
  fi
}

if [ "$WORKTREE_SLOT" = "0" ] && [ -f supabase/config.toml ] && \
   head -1 supabase/config.toml 2>/dev/null | grep -q '^# WORKTREE_SLOT='; then
  echo -e "${RED}Slot 0 (main) but supabase/config.toml carries a worktree slot marker.${NC}" >&2
  echo -e "${YELLOW}Restore with:${NC}" >&2
  echo -e "${YELLOW}  git update-index --no-skip-worktree supabase/config.toml${NC}" >&2
  echo -e "${YELLOW}  git checkout supabase/config.toml${NC}" >&2
  exit 1
fi

if [ "$WORKTREE_SLOT" != "0" ]; then
  apply_slot_offset_to_config "$WORKTREE_SLOT"
fi

PROJECT_NAME=$(grep -E '^project_id' supabase/config.toml 2>/dev/null | sed -E 's/project_id = "(.*)"/\1/' || basename "$(pwd)")
DEV_PORT_DEFAULT=$((3000 + WORKTREE_SLOT))
DEV_PORT="${DEV_PORT:-$DEV_PORT_DEFAULT}"
echo ""
echo "========================================="
echo "  $PROJECT_NAME: Dev Environment Startup"
if [ "$WORKTREE_SLOT" != "0" ]; then
  echo "  Worktree slot: ${WORKTREE_SLOT} (Supabase API :$((54321 + WORKTREE_SLOT * 10)), Next :${DEV_PORT})"
  echo "  Note: supabase/config.toml is skip-worktree'd. Undo with:"
  echo "    git update-index --no-skip-worktree supabase/config.toml \\"
  echo "      && git checkout supabase/config.toml"
fi
echo "========================================="
echo ""

echo -n "  Docker Desktop ......... "
if ! docker info > /dev/null 2>&1; then
  echo -e "${RED}FAIL${NC} - not running"
  if [[ "$OSTYPE" == darwin* ]]; then
    echo "    Opening Docker Desktop..."
    open -a Docker
  elif command -v cmd.exe >/dev/null 2>&1; then
    echo "    Starting Docker Desktop via WSL2..."
    cmd.exe /c "start" "Docker Desktop" 2>/dev/null || true
  elif command -v systemctl >/dev/null 2>&1; then
    echo "    Starting Docker via systemctl (may require sudo)..."
    sudo systemctl start docker 2>/dev/null || true
  else
    echo "    Start Docker manually, then re-run this script."
    exit 1
  fi
  WAIT=0
  while ! docker info > /dev/null 2>&1; do
    sleep 2
    WAIT=$((WAIT + 2))
    if [ $WAIT -ge 120 ]; then
      echo -e "    ${RED}Docker did not start after 120s. Open it manually and retry.${NC}"
      exit 1
    fi
  done
  echo -e "    ${GREEN}OK - ready (${WAIT}s)${NC}"
else
  echo -e "${GREEN}OK - running${NC}"
fi

# WHY: GoTrue and the edge runtime read these from the shell at `supabase start`, not from the file.
echo -n "  Function env ........... "
FUNCTIONS_ENV="supabase/functions/.env"
if [ ! -f "$FUNCTIONS_ENV" ]; then
  GENERATED_SECRET="v1,whsec_$(openssl rand -base64 32 | tr -d '=+/' | cut -c1-40)"

  DERIVED_FROM_EMAIL=""
  if [ -f "apps/web/.env.local" ]; then
    DERIVED_FROM_EMAIL=$(grep -E '^RESEND_FROM_EMAIL=' apps/web/.env.local | cut -d'=' -f2- | tr -d '"' || true)
  fi

  if [ -f "supabase/functions/.env.example" ]; then
    sed "s|v1,whsec_REPLACE_ME|${GENERATED_SECRET}|g" supabase/functions/.env.example > "$FUNCTIONS_ENV"
    if [ -n "$DERIVED_FROM_EMAIL" ] && grep -q 'RESEND_FROM_EMAIL=' "$FUNCTIONS_ENV" 2>/dev/null; then
      sedi "s|RESEND_FROM_EMAIL=.*|RESEND_FROM_EMAIL=${DERIVED_FROM_EMAIL}|" "$FUNCTIONS_ENV"
    fi
  else
    cat > "$FUNCTIONS_ENV" <<ENVEOF
# Generated by scripts/dev-start.sh. Commit supabase/functions/.env.example
# with a REPLACE_ME placeholder instead of this file (it contains a real secret).
SEND_EMAIL_HOOK_SECRET=${GENERATED_SECRET}
LOCAL_EMAIL_CAPTURE=true
NEXT_PUBLIC_SITE_URL=http://localhost:3000
ENVEOF
    [ -n "$DERIVED_FROM_EMAIL" ] && echo "RESEND_FROM_EMAIL=${DERIVED_FROM_EMAIL}" >> "$FUNCTIONS_ENV"
  fi
  echo -e "${GREEN}OK - created (secret generated)${NC}"
  echo -e "    ${YELLOW}supabase/functions/.env was created with a fresh secret.${NC}"
  echo -e "    ${YELLOW}Set SEND_EMAIL_HOOK_SECRET in remote Supabase secrets separately.${NC}"
  echo -e "    ${YELLOW}Never commit this file (it contains a real secret value).${NC}"
else
  echo -e "${GREEN}OK - exists${NC}"
fi

# shellcheck disable=SC1090
set -a
source "$FUNCTIONS_ENV" || true
set +a

echo -n "  Supabase local ......... "
if docker ps --format '{{.Names}}' | grep -q "^supabase_db_${PROJECT_NAME}$"; then
  echo -e "${GREEN}OK - running${NC}"
else
  echo -e "${YELLOW}starting...${NC}"
  if [ -f .claude/skills/setup-providers/scripts/build-auth-templates.sh ]; then
    bash .claude/skills/setup-providers/scripts/build-auth-templates.sh "Pareto" "support@example.com" > /dev/null 2>&1 \
      || echo -e "    ${YELLOW}WARN - auth template bake skipped; 'supabase start' may fail on config parse${NC}"
  fi
  supabase stop --project-id "$PROJECT_NAME" > /dev/null 2>&1 || true
  sleep 2
  # WHY: a listener here belongs to another project, so never stop it.
  MY_API_PORT=$(grep -A5 '^\[api\]' supabase/config.toml | grep -E '^\s*port\s*=' | head -1 | grep -oE '[0-9]+' || true)
  if [ -n "$MY_API_PORT" ] && lsof -ti:"${MY_API_PORT}" -sTCP:LISTEN >/dev/null 2>&1; then
    echo -e "    ${RED}FAIL - port ${MY_API_PORT} (Supabase API) is already in use by another process or project.${NC}" >&2
    echo -e "    ${YELLOW}Stop it yourself, or use a free slot (0-9): SUPABASE_WORKTREE_SLOT=N pnpm dev:start${NC}" >&2
    exit 1
  fi
  if ! pnpm supabase:start; then
    echo -e "    ${RED}FAIL - Supabase failed to start. Run 'pnpm supabase:start' manually.${NC}"
    exit 1
  fi
  echo -e "    ${GREEN}OK - ready${NC}"
fi

if [ -d "supabase/functions/send-email-hook" ]; then
  API_PORT=$(grep -A5 '^\[api\]' supabase/config.toml | grep -E '^\s*port\s*=' | head -1 | grep -oE '[0-9]+' || echo "54321")
  HOOK_URL="http://127.0.0.1:${API_PORT}/functions/v1/send-email-hook"
  echo -n "  send-email-hook ........ "
  for i in $(seq 1 10); do
    code=$(curl -s -o /dev/null -w "%{http_code}" -X POST "$HOOK_URL" 2>/dev/null || echo "000")
    if [ "$code" = "401" ] || [ "$code" = "400" ]; then
      echo -e "${GREEN}OK ($code)${NC}"
      break
    fi
    if [ "$i" = "10" ]; then
      echo -e "${YELLOW}timeout (last=${code}) — auth emails may fail on first send${NC}"
      echo -e "    ${YELLOW}If this persists, run: supabase functions serve send-email-hook${NC}"
    fi
    sleep 1
  done
  unset API_PORT HOOK_URL
fi

echo -n "  Environment (.env.local)  "
if [ ! -f apps/web/.env.local ]; then
  echo -e "${YELLOW}MISSING${NC}"
  if [ -f apps/web/.env.example ]; then
    cp apps/web/.env.example apps/web/.env.local
    echo "    Copied apps/web/.env.example -> apps/web/.env.local"
  fi
fi

SUPABASE_ENV=$(pnpm supabase status -o env 2>/dev/null || true)
ANON_KEY=$(echo "$SUPABASE_ENV" | grep '^PUBLISHABLE_KEY=' | cut -d'=' -f2-)
[ -z "$ANON_KEY" ] && ANON_KEY=$(echo "$SUPABASE_ENV" | grep '^ANON_KEY=' | cut -d'=' -f2-)
SERVICE_ROLE_KEY=$(echo "$SUPABASE_ENV" | grep '^SECRET_KEY=' | cut -d'=' -f2-)
[ -z "$SERVICE_ROLE_KEY" ] && SERVICE_ROLE_KEY=$(echo "$SUPABASE_ENV" | grep '^SERVICE_ROLE_KEY=' | cut -d'=' -f2-)
API_URL=$(echo "$SUPABASE_ENV" | grep '^API_URL=' | cut -d'=' -f2-)

if [ -n "$ANON_KEY" ] && [ -n "$SERVICE_ROLE_KEY" ] && [ -f apps/web/.env.local ]; then
  UPDATED=false
  ENV_FILE="apps/web/.env.local"

  if [ -n "$API_URL" ] && grep -q "NEXT_PUBLIC_SUPABASE_URL=" "$ENV_FILE"; then
    CURRENT_URL=$(grep 'NEXT_PUBLIC_SUPABASE_URL=' "$ENV_FILE" | cut -d'=' -f2-)
    if [ "$CURRENT_URL" != "$API_URL" ]; then
      sedi "s|NEXT_PUBLIC_SUPABASE_URL=.*|NEXT_PUBLIC_SUPABASE_URL=${API_URL}|" "$ENV_FILE"
      UPDATED=true
    fi
  fi

  if grep -q "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=" "$ENV_FILE"; then
    CURRENT_ANON=$(grep 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=' "$ENV_FILE" | cut -d'=' -f2-)
    if [ "$CURRENT_ANON" != "$ANON_KEY" ]; then
      sedi "s|NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=.*|NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${ANON_KEY}|" "$ENV_FILE"
      UPDATED=true
    fi
  else
    echo "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${ANON_KEY}" >> "$ENV_FILE"
    UPDATED=true
  fi

  if grep -q "SUPABASE_SERVICE_ROLE_KEY=" "$ENV_FILE"; then
    CURRENT_SRK=$(grep 'SUPABASE_SERVICE_ROLE_KEY=' "$ENV_FILE" | cut -d'=' -f2-)
    if [ "$CURRENT_SRK" != "$SERVICE_ROLE_KEY" ]; then
      sedi "s|SUPABASE_SERVICE_ROLE_KEY=.*|SUPABASE_SERVICE_ROLE_KEY=${SERVICE_ROLE_KEY}|" "$ENV_FILE"
      UPDATED=true
    fi
  else
    echo "SUPABASE_SERVICE_ROLE_KEY=${SERVICE_ROLE_KEY}" >> "$ENV_FILE"
    UPDATED=true
  fi

  if [ "$UPDATED" = true ]; then
    echo -e "${GREEN}OK - auto-injected Supabase keys${NC}"
  else
    echo -e "${GREEN}OK${NC}"
  fi
else
  if [ -f apps/web/.env.local ] && grep -qE "your-anon-key|your-service-role-key|<run " apps/web/.env.local 2>/dev/null; then
    echo -e "${YELLOW}has placeholder values${NC}"
    echo -e "    ${YELLOW}Run 'pnpm supabase:status' and update the keys in apps/web/.env.local${NC}"
  else
    echo -e "${GREEN}OK${NC}"
  fi
fi

echo -n "  Port ${DEV_PORT} .............. "
# WHY: match listeners only, or this also returns the browsers connected to the port.
PORT_PIDS=$(lsof -ti:"${DEV_PORT}" -sTCP:LISTEN 2>/dev/null || true)
for pid in $PORT_PIDS; do
  PID_CWD=$(lsof -a -p "$pid" -d cwd -Fn 2>/dev/null | sed -n 's/^n//p')
  case "$PID_CWD/" in
    "$(pwd -P)"/*) ;;
    *)
      echo -e "${RED}FAIL - in use by another project (${PID_CWD:-pid $pid}).${NC}" >&2
      echo -e "    ${YELLOW}Stop it yourself, or use a free slot (0-9): SUPABASE_WORKTREE_SLOT=N pnpm dev:start${NC}" >&2
      exit 1
      ;;
  esac
done
if [ -n "$PORT_PIDS" ]; then
  PID_COUNT=$(echo "$PORT_PIDS" | wc -l | tr -d ' ')
  echo -e "${YELLOW}occupied (${PID_COUNT} process(es))${NC}"
  echo "$PORT_PIDS" | xargs kill 2>/dev/null || true
  sleep 1
  REMAINING=$(lsof -ti:"${DEV_PORT}" -sTCP:LISTEN 2>/dev/null || true)
  if [ -n "$REMAINING" ]; then
    echo "$REMAINING" | xargs kill -9 2>/dev/null || true
    sleep 1
  fi
  echo -e "    ${GREEN}OK - freed${NC}"
else
  echo -e "${GREEN}OK - available${NC}"
fi

echo ""
echo "========================================="
echo -e "  ${GREEN}Starting Next.js dev server...${NC}"
echo "========================================="
echo ""
PORT=${DEV_PORT} pnpm --filter @repo/web dev
