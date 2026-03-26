#!/bin/bash
# Start local development environment: Docker check, Supabase, Next.js
# Usage: ./scripts/dev-start.sh
# Platforms: macOS, Linux, WSL2. Windows users should run this inside WSL2.

set -e

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

PROJECT_NAME=$(basename "$(pwd)")
echo ""
echo "========================================="
echo "  $PROJECT_NAME: Dev Environment Startup"
echo "========================================="
echo ""

# 1. Check Docker
echo -n "1. Docker Desktop... "
if ! docker info > /dev/null 2>&1; then
  echo -e "${RED}not running${NC}"
  if [[ "$OSTYPE" == darwin* ]]; then
    echo "   Opening Docker Desktop..."
    open -a Docker
  else
    echo "   Start Docker manually, then re-run this script."
    exit 1
  fi
  WAIT=0
  while ! docker info > /dev/null 2>&1; do
    sleep 2
    WAIT=$((WAIT + 2))
    if [ $WAIT -ge 120 ]; then
      echo -e "   ${RED}Docker did not start after 120s. Open it manually and retry.${NC}"
      exit 1
    fi
  done
  echo -e "   ${GREEN}Docker is ready (${WAIT}s)${NC}"
else
  echo -e "${GREEN}running${NC}"
fi

# 2. Start Supabase
echo -n "2. Supabase local... "
if supabase status > /dev/null 2>&1; then
  echo -e "${GREEN}already running${NC}"
else
  echo "starting..."
  pnpm supabase:start
  echo -e "   ${GREEN}Supabase is ready${NC}"
fi

# 3. Free port 3000 if occupied
echo -n "3. Port 3000... "
PORT_PIDS=$(lsof -ti:3000 2>/dev/null || true)
if [ -n "$PORT_PIDS" ]; then
  PID_COUNT=$(echo "$PORT_PIDS" | wc -l | tr -d ' ')
  echo -e "${YELLOW}occupied (${PID_COUNT} process(es)), freeing...${NC}"
  echo "$PORT_PIDS" | xargs kill 2>/dev/null || true
  sleep 1
  REMAINING=$(lsof -ti:3000 2>/dev/null || true)
  if [ -n "$REMAINING" ]; then
    echo "$REMAINING" | xargs kill -9 2>/dev/null || true
    sleep 1
  fi
  echo -e "   ${GREEN}Port 3000 freed${NC}"
else
  echo -e "${GREEN}available${NC}"
fi

# 4. Start Next.js
echo ""
echo "========================================="
echo -e "  ${GREEN}Starting Next.js dev server...${NC}"
echo "========================================="
echo ""
pnpm dev
