#!/bin/bash
# Start local development environment: Docker check, Supabase, Next.js
# Usage: ./scripts/dev-start.sh
# Platforms: macOS, Linux, WSL2. Windows users should run this inside WSL2.

set -e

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
  # Stop any other Supabase project occupying the same ports
  OTHER_DB=$(docker ps --format '{{.Names}}' | grep 'supabase_db_' | grep -v "supabase_db_${PROJECT_NAME}" | head -1)
  if [ -n "$OTHER_DB" ]; then
    OTHER_ID=$(echo "$OTHER_DB" | sed "s/supabase_db_//")
    echo -e "${YELLOW}stopping other project: ${OTHER_ID}${NC}"
    supabase stop --project-id "$OTHER_ID" > /dev/null 2>&1 || true
  fi
  echo -e "${YELLOW}starting...${NC}"
  # Clean up zombie state from previous failed starts
  supabase stop > /dev/null 2>&1 || true
  pnpm supabase:start
  echo -e "    ${GREEN}OK - ready${NC}"
fi

# 2.5. Check apps/web/.env.local
echo -n "  Environment (.env.local)  "
if [ ! -f apps/web/.env.local ]; then
  echo -e "${YELLOW}MISSING${NC}"
  if [ -f apps/web/.env.example ]; then
    cp apps/web/.env.example apps/web/.env.local
    echo "    Copied apps/web/.env.example -> apps/web/.env.local"
  fi
  echo -e "    ${YELLOW}Run 'pnpm supabase:status' and update the keys in apps/web/.env.local${NC}"
elif grep -q "your_supabase_project_url\|<run 'pnpm supabase:status'\|your-anon-key\|your-service-role-key" apps/web/.env.local; then
  echo -e "${YELLOW}has placeholder values${NC}"
  echo -e "    ${YELLOW}Run 'pnpm supabase:status' and update the keys in apps/web/.env.local${NC}"
else
  echo -e "${GREEN}OK${NC}"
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
pnpm --filter @blueprint/web dev -- --port ${DEV_PORT}
