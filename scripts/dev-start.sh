#!/bin/bash
# Start local development environment: Docker check, Supabase, Next.js
# Usage: ./scripts/dev-start.sh
# Platforms: macOS, Linux, WSL2. Windows users should run this inside WSL2.

set -eo pipefail

# Portable sed in-place: macOS uses -i '', GNU sed uses -i
if sed --version 2>/dev/null | grep -q GNU; then
  sedi() { sed -i "$@"; }
else
  sedi() { sed -i '' "$@"; }
fi

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

# ============================================================================
# Per-worktree Supabase isolation (ADR-0102)
#
# Multiple git worktrees running `pnpm dev:start` in parallel previously shared
# slot 0 (ports 54321-54324, project_id "pareto"), causing schema contention
# when one worktree ran a migration while another was reading.
#
# Resolution: each worktree picks a SLOT (0-9). Slot 0 is reserved for the main
# working tree. Worktrees auto-detect a slot from the path (`trees/phase-N`,
# numeric suffix in basename, or stable hash fallback). All Supabase ports get
# an offset of `SLOT * 10`, and project_id is suffixed with `-N`.
#
# Slot 0: ports 54320-54329, project_id "pareto",   dev :3000
# Slot 1: ports 54330-54339, project_id "pareto-1", dev :3001
# Slot 2: ports 54340-54349, project_id "pareto-2", dev :3002
# ...
#
# Override per worktree (highest priority): export SUPABASE_WORKTREE_SLOT=N
# in `apps/web/.env.local` or shell before running `pnpm dev:start`.
# ============================================================================

slot_in_use_by_other() {
  # Returns 0 (true) if the slot's API port is bound by a process other than
  # our own already-running Supabase instance (idempotent re-run case).
  # Catches both other pareto worktrees AND unrelated Supabase projects
  # (e.g. a sibling project squatting slot 1 ports).
  local slot="$1"
  local our_target="supabase_db_pareto-${slot}"
  [ "$slot" = "0" ] && our_target="supabase_db_pareto"

  # Our own container running on this slot? Slot belongs to us.
  if docker ps --format '{{.Names}}' 2>/dev/null | grep -qx "$our_target"; then
    return 1
  fi

  local api_port=$((54321 + slot * 10))
  if lsof -ti:"${api_port}" >/dev/null 2>&1; then
    return 0
  fi
  return 1
}

candidate_slot_from_path() {
  local root basename_root
  root=$(git rev-parse --show-toplevel 2>/dev/null || pwd)
  basename_root=$(basename "$root")

  # 1. Main working tree (not under trees/): slot 0.
  if ! echo "$root" | grep -q "/trees/"; then
    echo "0"
    return
  fi

  # 2. `trees/phase-N-...` convention used by /start-wave.
  local phase_num
  phase_num=$(echo "$basename_root" | grep -oE '^phase-[0-9]+' | grep -oE '[0-9]+' | head -1)
  if [ -n "$phase_num" ] && [ "$phase_num" -gt 0 ]; then
    echo "$((phase_num % 10))"
    return
  fi

  # 3. Any trailing number in the basename (e.g. `feat-x-3`).
  local trailing_num
  trailing_num=$(echo "$basename_root" | grep -oE '[0-9]+$')
  if [ -n "$trailing_num" ] && [ "$trailing_num" -gt 0 ]; then
    echo "$((trailing_num % 10))"
    return
  fi

  # 4. Stable hash of basename -> slot 1-9 (slot 0 reserved for main).
  local hash_slot
  hash_slot=$(printf '%s' "$basename_root" | shasum | cut -c1-8)
  echo "$(( (0x${hash_slot} % 9) + 1 ))"
}

detect_worktree_slot() {
  # Precedence:
  # 1. Explicit env override always wins (no collision check; caller takes ownership).
  if [ -n "$SUPABASE_WORKTREE_SLOT" ]; then
    echo "$SUPABASE_WORKTREE_SLOT"
    return
  fi

  # 2. Idempotency: if config.toml already carries a slot marker, reuse it.
  if [ -f supabase/config.toml ]; then
    local existing
    existing=$(head -1 supabase/config.toml | grep -oE 'WORKTREE_SLOT=[0-9]+' | grep -oE '[0-9]+')
    if [ -n "$existing" ]; then
      echo "$existing"
      return
    fi
  fi

  # 3. Compute candidate from path. Main repo -> 0 (no collision possible).
  local candidate
  candidate=$(candidate_slot_from_path)
  if [ "$candidate" = "0" ]; then
    echo "0"
    return
  fi

  # 4. First-run collision avoidance: walk slots starting at candidate,
  #    skipping any taken by another running Supabase project.
  local s i
  for i in $(seq 0 8); do
    s=$(( ((candidate - 1 + i) % 9) + 1 ))
    if ! slot_in_use_by_other "$s"; then
      echo "$s"
      return
    fi
  done

  # All slots 1-9 taken. Fall back to candidate and let the user resolve.
  echo "$candidate"
}

WORKTREE_SLOT=$(detect_worktree_slot)
export SUPABASE_WORKTREE_SLOT="$WORKTREE_SLOT"

# Apply slot offset to supabase/config.toml when running in a non-zero slot.
# Modifications are local to the worktree's working copy. Mark the file with
# `git update-index --skip-worktree` so the offset is not accidentally committed.
apply_slot_offset_to_config() {
  local slot="$1"
  local config="supabase/config.toml"
  local marker="# WORKTREE_SLOT=${slot} (managed by scripts/dev-start.sh, do NOT commit)"

  if [ ! -f "$config" ]; then
    return
  fi

  # Idempotent: if marker already present, leave file alone.
  if head -1 "$config" | grep -qF "WORKTREE_SLOT=${slot}"; then
    return
  fi

  # If a stale marker for a different slot exists, refuse and instruct the user.
  if head -1 "$config" | grep -q "^# WORKTREE_SLOT="; then
    echo -e "    ${RED}supabase/config.toml carries a different slot marker.${NC}"
    echo -e "    ${RED}Restore the file (git checkout supabase/config.toml) and re-run.${NC}"
    exit 1
  fi

  local offset=$((slot * 10))

  # Compute new ports relative to base values from config.toml.
  # base_port + offset; shadow_port stays in the same decade as db port.
  local base_api=54321 base_db=54322 base_shadow=54320 base_studio=54323
  local base_inbucket=54324 base_pooler=54329 base_analytics=54327
  local new_api=$((base_api + offset))
  local new_db=$((base_db + offset))
  local new_shadow=$((base_shadow + offset))
  local new_studio=$((base_studio + offset))
  local new_inbucket=$((base_inbucket + offset))
  local new_pooler=$((base_pooler + offset))
  local new_analytics=$((base_analytics + offset))

  # Section-scoped sed: only touch the `port = ...` line that follows each
  # target section header. macOS BSD sed and GNU sed both accept this form.
  sedi -E "/^\[api\]/,/^\[/ s/^port = ${base_api}$/port = ${new_api}/" "$config"
  sedi -E "/^\[db\]/,/^\[/ s/^port = ${base_db}$/port = ${new_db}/" "$config"
  sedi -E "/^\[db\]/,/^\[/ s/^shadow_port = ${base_shadow}$/shadow_port = ${new_shadow}/" "$config"
  sedi -E "/^\[db.pooler\]/,/^\[/ s/^port = ${base_pooler}$/port = ${new_pooler}/" "$config"
  sedi -E "/^\[studio\]/,/^\[/ s/^port = ${base_studio}$/port = ${new_studio}/" "$config"
  sedi -E "/^\[inbucket\]/,/^\[/ s/^port = ${base_inbucket}$/port = ${new_inbucket}/" "$config"
  sedi -E "/^\[analytics\]/,/^\[/ s/^port = ${base_analytics}$/port = ${new_analytics}/" "$config"

  # Append slot suffix to project_id so Docker container names are unique.
  sedi -E "s/^project_id = \"([^\"]+)\"$/project_id = \"\1-${slot}\"/" "$config"

  # Prepend marker so subsequent runs are idempotent and reviewers can spot it.
  local tmp
  tmp=$(mktemp)
  printf '%s\n' "$marker" > "$tmp"
  cat "$config" >> "$tmp"
  mv "$tmp" "$config"

  # Hide from git so nobody commits the offset by accident.
  git update-index --skip-worktree "$config" 2>/dev/null || true
}

if [ "$WORKTREE_SLOT" != "0" ]; then
  apply_slot_offset_to_config "$WORKTREE_SLOT"
fi

PROJECT_NAME=$(grep -E '^project_id' supabase/config.toml 2>/dev/null | sed -E 's/project_id = "(.*)"/\1/' || basename "$(pwd)")
# Default DEV_PORT offsets by slot so parallel Next.js servers do not clash.
DEV_PORT_DEFAULT=$((3000 + WORKTREE_SLOT))
DEV_PORT="${DEV_PORT:-$DEV_PORT_DEFAULT}"
echo ""
echo "========================================="
echo "  $PROJECT_NAME: Dev Environment Startup"
if [ "$WORKTREE_SLOT" != "0" ]; then
  echo "  Worktree slot: ${WORKTREE_SLOT} (Supabase API :${SUPABASE_WORKTREE_SLOT:+}$((54321 + WORKTREE_SLOT * 10)), Next :${DEV_PORT})"
fi
echo "========================================="
echo ""

# 1. Check Docker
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

# 2. Start Supabase
echo -n "  Supabase local ......... "
# Check if THIS project's Supabase is running (not just any Supabase instance).
# `supabase status` returns OK for any running instance, which would mask port conflicts.
if docker ps --format '{{.Names}}' | grep -q "^supabase_db_${PROJECT_NAME}$"; then
  echo -e "${GREEN}OK - running${NC}"
else
  # Only stop another project if it occupies OUR ports (safety fallback).
  # With unique port slots per project, this should rarely trigger.
  MY_API_PORT=$(grep -A5 '^\[api\]' supabase/config.toml | grep -E '^\s*port\s*=' | head -1 | grep -oE '[0-9]+')
  if [ -n "$MY_API_PORT" ] && lsof -ti:${MY_API_PORT} >/dev/null 2>&1; then
    OTHER_DB=$(docker ps --format '{{.Names}}' | grep 'supabase_db_' | grep -v "supabase_db_${PROJECT_NAME}" | head -1)
    if [ -n "$OTHER_DB" ]; then
      OTHER_ID=$(echo "$OTHER_DB" | sed "s/supabase_db_//")
      echo -e "${YELLOW}port conflict: stopping ${OTHER_ID}${NC}"
      supabase stop --project-id "$OTHER_ID" > /dev/null 2>&1 || true
    fi
  fi
  echo -e "${YELLOW}starting...${NC}"
  # Clean up zombie state from previous failed starts (this project only)
  supabase stop --project-id "$PROJECT_NAME" > /dev/null 2>&1 || true
  sleep 2
  if ! pnpm supabase:start; then
    echo -e "    ${RED}FAIL - Supabase failed to start. Run 'pnpm supabase:start' manually.${NC}"
    exit 1
  fi
  echo -e "    ${GREEN}OK - ready${NC}"
fi

# 2.5. Check apps/web/.env.local and auto-inject Supabase keys
echo -n "  Environment (.env.local)  "
if [ ! -f apps/web/.env.local ]; then
  echo -e "${YELLOW}MISSING${NC}"
  if [ -f apps/web/.env.example ]; then
    cp apps/web/.env.example apps/web/.env.local
    echo "    Copied apps/web/.env.example -> apps/web/.env.local"
  fi
fi

# Auto-inject Supabase keys from running instance (single call)
SUPABASE_ENV=$(pnpm supabase status -o env 2>/dev/null || true)
ANON_KEY=$(echo "$SUPABASE_ENV" | grep '^ANON_KEY=' | cut -d'=' -f2-)
SERVICE_ROLE_KEY=$(echo "$SUPABASE_ENV" | grep '^SERVICE_ROLE_KEY=' | cut -d'=' -f2-)
API_URL=$(echo "$SUPABASE_ENV" | grep '^API_URL=' | cut -d'=' -f2-)

if [ -n "$ANON_KEY" ] && [ -n "$SERVICE_ROLE_KEY" ] && [ -f apps/web/.env.local ]; then
  UPDATED=false
  ENV_FILE="apps/web/.env.local"

  # Update NEXT_PUBLIC_SUPABASE_URL
  if [ -n "$API_URL" ] && grep -q "NEXT_PUBLIC_SUPABASE_URL=" "$ENV_FILE"; then
    CURRENT_URL=$(grep 'NEXT_PUBLIC_SUPABASE_URL=' "$ENV_FILE" | cut -d'=' -f2-)
    if [ "$CURRENT_URL" != "$API_URL" ]; then
      sedi "s|NEXT_PUBLIC_SUPABASE_URL=.*|NEXT_PUBLIC_SUPABASE_URL=${API_URL}|" "$ENV_FILE"
      UPDATED=true
    fi
  fi

  # Update NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (always replace if different)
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

  # Update SUPABASE_SERVICE_ROLE_KEY (always replace if different)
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

# 3. Free dev port if occupied
echo -n "  Port ${DEV_PORT} .............. "
PORT_PIDS=$(lsof -ti:${DEV_PORT} 2>/dev/null || true)
if [ -n "$PORT_PIDS" ]; then
  PID_COUNT=$(echo "$PORT_PIDS" | wc -l | tr -d ' ')
  echo -e "${YELLOW}occupied (${PID_COUNT} process(es))${NC}"
  echo "$PORT_PIDS" | xargs kill 2>/dev/null || true
  sleep 1
  REMAINING=$(lsof -ti:${DEV_PORT} 2>/dev/null || true)
  if [ -n "$REMAINING" ]; then
    echo "$REMAINING" | xargs kill -9 2>/dev/null || true
    sleep 1
  fi
  echo -e "    ${GREEN}OK - freed${NC}"
else
  echo -e "${GREEN}OK - available${NC}"
fi

# 4. Start Next.js
echo ""
echo "========================================="
echo -e "  ${GREEN}Starting Next.js dev server...${NC}"
echo "  Mobile? Open another terminal: pnpm dev:mobile"
echo "========================================="
echo ""
PORT=${DEV_PORT} pnpm --filter @pareto/web dev
