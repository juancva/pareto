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

PROJECT_NAME=$(grep -E '^project_id' supabase/config.toml 2>/dev/null | sed -E 's/project_id = "(.*)"/\1/' || basename "$(pwd)")
DEV_PORT="${DEV_PORT:-3000}"
echo ""
echo "========================================="
echo "  $PROJECT_NAME: Dev Environment Startup"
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
PORT=${DEV_PORT} pnpm --filter @blueprint/web dev
