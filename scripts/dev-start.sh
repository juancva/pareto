#!/bin/bash

set -eo pipefail

if [[ "$(sed --version 2>/dev/null)" == *GNU* ]]; then
  sedi() { sed -i "$@"; }
else
  sedi() { sed -i '' "$@"; }
fi

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

# shellcheck source=scripts/local-ports.sh
source "$(dirname "$0")/local-ports.sh"
CONFIG="supabase/config.toml"

SLOT_LOCK=""
CONFIG_TMP=""

unlock_slot_choice() {
  local interrupted=""
  trap 'interrupted=130' INT
  trap 'interrupted=143' TERM
  trap - EXIT
  if [ -n "$CONFIG_TMP" ]; then rm -f "$CONFIG_TMP" || true; fi
  if [ -n "$SLOT_LOCK" ]; then
    (trap '' INT TERM; exec rmdir "$SLOT_LOCK") 2>/dev/null || {
      case "$?" in
        130|143) (trap '' INT TERM; exec rmdir "$SLOT_LOCK") ;;
      esac
    }
    SLOT_LOCK=""
  fi
  trap - INT TERM
  if [ -n "$interrupted" ]; then exit "$interrupted"; fi
}

lock_slot_choice() {
  local git_dir lock interrupted=""
  git_dir=$(git rev-parse --git-common-dir 2>/dev/null) || return 0
  lock="$(cd "$git_dir" && pwd -P)/dev-start-slot.lock"
  trap unlock_slot_choice EXIT
  for _ in $(seq 1 30); do
    trap 'interrupted=130' INT
    trap 'interrupted=143' TERM
    if (trap '' INT TERM; exec mkdir "$lock") 2>/dev/null; then
      SLOT_LOCK="$lock"
    fi
    trap 'exit 130' INT
    trap 'exit 143' TERM
    if [ -n "$interrupted" ]; then exit "$interrupted"; fi
    if [ -n "$SLOT_LOCK" ]; then return; fi
    sleep 1
  done
  echo -e "${RED}Another pnpm dev:start has been choosing a slot for 30 seconds.${NC}" >&2
  echo -e "${YELLOW}If none is running, delete this folder and try again: ${lock}${NC}" >&2
  exit 1
}

slot_ports_in_use() {
  local ports pids
  ports=$(config_all_ports "$CONFIG" | awk -v offset=$(($1 * 10)) '{ printf "%s%d", (NR > 1 ? "," : ""), $1 + offset }')
  pids=$(lsof -ti:"$ports" 2>/dev/null) || true
  [ -n "$pids" ]
}

port_stays_busy() {
  local port="$1" seconds="$2"
  while lsof -ti:"$port" -sTCP:LISTEN >/dev/null 2>&1; do
    if [ "$seconds" -eq 0 ]; then return 0; fi
    seconds=$((seconds - 1))
    sleep 1
  done
  return 1
}

sibling_worktree_with_slot() {
  local slot="$1" wt my_root
  my_root=$(git rev-parse --show-toplevel 2>/dev/null) || return 0
  while IFS= read -r wt; do
    if [ ! "$wt" -ef "$my_root" ] && \
       head -1 "$wt/$CONFIG" 2>/dev/null | grep -qF "WORKTREE_SLOT=${slot} "; then
      echo "$wt"
      return
    fi
  done < <(git worktree list --porcelain 2>/dev/null | sed -n 's/^worktree //p')
}

assert_forced_slot_is_valid() {
  local slot="${SUPABASE_WORKTREE_SLOT:-}"
  if [ -z "$slot" ]; then
    return
  fi
  if is_linked_worktree; then
    if ! [[ "$slot" =~ ^[1-9]$ ]]; then
      echo -e "${RED}Slot ${slot} is not for a worktree. Slot 0 belongs to the main checkout. In a worktree use a slot 1-9, or leave SUPABASE_WORKTREE_SLOT out to get a free one.${NC}" >&2
      exit 1
    fi
  elif [ "$slot" != "0" ]; then
    echo -e "${RED}Slot ${slot} needs a linked worktree. In the main checkout it would hide your edits of $CONFIG from git. Leave SUPABASE_WORKTREE_SLOT out.${NC}" >&2
    exit 1
  fi
}

detect_worktree_slot() {
  if ! is_linked_worktree; then
    echo "0"
    return
  fi

  if [ -n "${SUPABASE_WORKTREE_SLOT:-}" ]; then
    echo "$SUPABASE_WORKTREE_SLOT"
    return
  fi

  if [ -f supabase/config.toml ]; then
    local existing
    existing=$(config_slot "$CONFIG")
    if [ -n "$existing" ]; then
      echo "$existing"
      return
    fi
  fi

  local path_hash i s volumes database
  volumes=$(docker volume ls --format '{{.Name}}' 2>/dev/null) || {
    echo -e "${RED}Could not list the Docker volumes, so a free slot cannot be told from a taken one. Check Docker and start again.${NC}" >&2
    exit 1
  }
  database="supabase_db_$(config_project_id "$CONFIG")"
  path_hash=$(pwd -P | cksum | cut -d' ' -f1)
  for i in $(seq 0 8); do
    s=$(( (path_hash + i) % 9 + 1 ))
    if ! grep -qxF "$database-$s" <<< "$volumes" && \
       [ -z "$(sibling_worktree_with_slot "$s")" ] && ! slot_ports_in_use "$s"; then
      echo "$s"
      return
    fi
  done

  echo -e "${RED}All Supabase local slots 1-9 are occupied or pinned.${NC}" >&2
  echo -e "${YELLOW}For a worktree already removed, this frees its slot and deletes its data: pnpm supabase stop --no-backup --project-id $(config_project_id "$CONFIG")-N${NC}" >&2
  echo -e "${YELLOW}Or force one with: SUPABASE_WORKTREE_SLOT=N pnpm dev:start${NC}" >&2
  exit 1
}

assert_config_project_id_is_kept_by_supabase() {
  local project_id slot
  project_id=$(config_project_id "$CONFIG")
  slot=$(config_slot "$CONFIG")
  assert_project_id_is_kept_by_supabase "project_id in $CONFIG" "${project_id%"${slot:+-$slot}"}"
}

assert_forced_slot_is_valid
assert_config_project_id_is_kept_by_supabase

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

lock_slot_choice
WORKTREE_SLOT=$(detect_worktree_slot)
export SUPABASE_WORKTREE_SLOT="$WORKTREE_SLOT"

assert_slot_is_ours() {
  local slot="$1" sibling
  sibling=$(sibling_worktree_with_slot "$slot")
  if [ -z "$sibling" ]; then
    return
  fi
  echo -e "    ${RED}Slot ${slot} belongs to ${sibling}. Two checkouts cannot share a database.${NC}" >&2
  if head -1 "$CONFIG" | grep -q "^# WORKTREE_SLOT="; then
    print_config_restore_steps "$CONFIG"
  else
    echo -e "    ${YELLOW}Run pnpm dev:start without SUPABASE_WORKTREE_SLOT to get a free slot.${NC}" >&2
  fi
  exit 1
}

apply_slot_offset_to_config() {
  local slot="$1"
  local config="$CONFIG"
  local marker="# WORKTREE_SLOT=${slot} (managed by scripts/dev-start.sh, do NOT commit)"

  if [ ! -f "$config" ]; then
    return
  fi

  if head -1 "$config" 2>/dev/null | grep -qF "WORKTREE_SLOT=${slot} "; then
    assert_config_of_slot "$config" "$slot"
    return
  fi

  if head -1 "$config" 2>/dev/null | grep -q "^# WORKTREE_SLOT="; then
    echo -e "    ${RED}$config carries a different slot marker.${NC}" >&2
    print_config_restore_steps "$config" "$slot"
    exit 1
  fi

  CONFIG_TMP=$(mktemp) || { echo -e "${RED}mktemp failed${NC}" >&2; exit 1; }

  printf '%s\n' "$marker" > "$CONFIG_TMP"
  cat "$config" >> "$CONFIG_TMP"
  move_config_to_slot "$CONFIG_TMP" "$slot"

  mv "$CONFIG_TMP" "$config"
  CONFIG_TMP=""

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
  print_config_restore_steps "$CONFIG"
  exit 1
fi

if [ "$WORKTREE_SLOT" != "0" ]; then
  assert_slot_is_ours "$WORKTREE_SLOT"
  apply_slot_offset_to_config "$WORKTREE_SLOT"
fi
unlock_slot_choice

PROJECT_NAME=$(config_project_id "$CONFIG")
API_PORT=$(config_port "$CONFIG" api port)
DEV_PORT_DEFAULT=$(config_app_port "$CONFIG")
if [ -z "$PROJECT_NAME" ] || [ -z "$API_PORT" ] || [ -z "$DEV_PORT_DEFAULT" ]; then
  echo -e "${RED}$CONFIG needs a project_id, a port in [api] and a local site_url with a port in [auth].${NC}" >&2
  exit 1
fi
DEV_PORT="${DEV_PORT:-$DEV_PORT_DEFAULT}"
echo ""
echo "========================================="
echo "  $PROJECT_NAME: Dev Environment Startup"
if [ "$WORKTREE_SLOT" != "0" ]; then
  echo "  Worktree slot: ${WORKTREE_SLOT} (Supabase API :${API_PORT}, Next :${DEV_PORT})"
  echo "  Note: supabase/config.toml is skip-worktree'd. Undo with:"
  echo "    git update-index --no-skip-worktree supabase/config.toml \\"
  echo "      && git checkout supabase/config.toml"
fi
echo "========================================="
echo ""

# GoTrue and the edge runtime read these from the shell at `supabase start`, not from the file.
echo -n "  Function env ........... "
FUNCTIONS_ENV="supabase/functions/.env"
if [ ! -f "$FUNCTIONS_ENV" ]; then
  GENERATED_SECRET="v1,whsec_$(openssl rand -base64 32 | tr -d '=+/' | cut -c1-40)"

  sed "s|v1,whsec_REPLACE_ME|${GENERATED_SECRET}|g" supabase/functions/.env.example > "$FUNCTIONS_ENV"
  echo -e "${GREEN}OK - created (secret generated)${NC}"
  echo -e "    ${YELLOW}Hosted projects need their own SEND_EMAIL_HOOK_SECRET.${NC}"
else
  echo -e "${GREEN}OK - exists${NC}"
fi

set_env() {
  local key="$1" value="$2" env_file="$3"
  if grep -qxF "${key}=${value}" "$env_file"; then
    return
  fi
  if grep -q "^${key}=" "$env_file"; then
    sedi "s|^${key}=.*|${key}=${value}|" "$env_file"
  else
    printf '\n%s=%s\n' "$key" "$value" >> "$env_file"
  fi
}

SMTP_PORT=$(config_port "$CONFIG" local_smtp smtp_port)
[ -n "$SMTP_PORT" ] && set_env MAILPIT_PORT "$SMTP_PORT" "$FUNCTIONS_ENV"

set_local_address_port() {
  local key="$1" port="$2" env_file="$3"
  sedi -E "s#^(${key}=\"?http://(localhost|127\.0\.0\.1)):[0-9]+(/?\"?)\$#\1:${port}\3#" "$env_file"
}

set_local_address_port NEXT_PUBLIC_SITE_URL "$DEV_PORT" "$FUNCTIONS_ENV"
set_local_address_port ALLOWED_ORIGINS "$DEV_PORT" "$FUNCTIONS_ENV"

set -a
# shellcheck disable=SC1090
source "$FUNCTIONS_ENV" || true
set +a

print_port_conflict_steps() {
  echo -e "    ${YELLOW}Stop what uses it, then run pnpm dev:start again.${NC}" >&2
  if [ "$WORKTREE_SLOT" != "0" ]; then
    echo -e "    ${YELLOW}Or move this worktree to another slot, N from 1 to 9.${NC}" >&2
    print_config_restore_steps "$CONFIG" N
  fi
}

echo -n "  Supabase local ......... "
RUNNING_CONTAINERS=$(docker ps --format '{{.Names}}') || RUNNING_CONTAINERS=""
if grep -qxF "supabase_db_${PROJECT_NAME}" <<< "$RUNNING_CONTAINERS"; then
  echo -e "${GREEN}OK - running${NC}"
else
  echo -e "${YELLOW}starting...${NC}"
  pnpm supabase stop --project-id "$PROJECT_NAME" > /dev/null 2>&1 || true
  if port_stays_busy "$API_PORT" 2; then
    echo -e "    ${RED}FAIL - port ${API_PORT} (Supabase API) is already in use by another process or project.${NC}" >&2
    print_port_conflict_steps
    exit 1
  fi
  if ! pnpm supabase:start; then
    echo -e "    ${RED}FAIL - Supabase failed to start. Run 'pnpm supabase:start' manually.${NC}"
    exit 1
  fi
  echo -e "    ${GREEN}OK - ready${NC}"
fi

HOOK_URL="http://127.0.0.1:${API_PORT}/functions/v1/send-email-hook"
echo -n "  send-email-hook ........ "
for i in $(seq 1 10); do
  code=$(curl -s -o /dev/null -w "%{http_code}" -X POST "$HOOK_URL" 2>/dev/null || echo "000")
  if [ "$code" = "401" ] || [ "$code" = "400" ]; then
    echo -e "${GREEN}OK ($code)${NC}"
    break
  fi
  if [ "$i" = "10" ]; then
    echo -e "${YELLOW}timeout (last=${code}): auth emails may fail on first send${NC}"
    echo -e "    ${YELLOW}If this persists, run: pnpm supabase functions serve send-email-hook${NC}"
  fi
  sleep 1
done

echo -n "  Environment (.env.local)  "
APP_ENV="apps/web/.env.local"
[ -f "$APP_ENV" ] || cp apps/web/.env.example "$APP_ENV"
set_local_address_port NEXT_PUBLIC_SITE_URL "$DEV_PORT" "$APP_ENV"

SUPABASE_ENV=$(pnpm supabase status -o env 2>/dev/null || true)
supabase_value() { sed -n "s/^$1=//p" <<< "$SUPABASE_ENV" | tr -d '"'; }
export NEXT_PUBLIC_SUPABASE_URL="http://127.0.0.1:${API_PORT}"
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=$(supabase_value PUBLISHABLE_KEY)
SUPABASE_SERVICE_ROLE_KEY=$(supabase_value SECRET_KEY)
export NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY SUPABASE_SERVICE_ROLE_KEY
if [ -z "$NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY" ] || [ -z "$SUPABASE_SERVICE_ROLE_KEY" ]; then
  echo -e "${RED}FAIL - Supabase did not give its keys. See pnpm supabase:status.${NC}" >&2
  exit 1
fi
for name in NEXT_PUBLIC_SUPABASE_URL NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY SUPABASE_SERVICE_ROLE_KEY; do
  set_env "$name" "${!name}" "$APP_ENV"
done
echo -e "${GREEN}OK${NC}"

echo -n "  Vault secrets .......... "
if docker exec -i "supabase_db_${PROJECT_NAME}" psql -U postgres -d postgres -qAt -v ON_ERROR_STOP=1 -v VERBOSITY=terse > /dev/null <<SQL
begin;
delete from vault.secrets where name in ('project_url', 'secret_key');
select vault.create_secret('http://api.supabase.internal:8000', 'project_url');
select vault.create_secret('${SUPABASE_SERVICE_ROLE_KEY}', 'secret_key');
commit;
SQL
then
  echo -e "${GREEN}OK${NC}"
else
  echo -e "${YELLOW}not saved: the database cannot call Edge Functions, so no one gets the notice of a Password Pause${NC}" >&2
fi

echo -n "  Port ${DEV_PORT} .............. "
# Match listeners only, or this also returns the browsers connected to the port.
PORT_PIDS=$(lsof -ti:"${DEV_PORT}" -sTCP:LISTEN 2>/dev/null || true)
for pid in $PORT_PIDS; do
  PID_CWD=$(lsof -a -p "$pid" -d cwd -Fn 2>/dev/null | sed -n 's/^n//p')
  case "$PID_CWD/" in
    "$(pwd -P)"/*) ;;
    *)
      echo -e "${RED}FAIL - in use by another project (${PID_CWD:-pid $pid}).${NC}" >&2
      print_port_conflict_steps
      exit 1
      ;;
  esac
done
if [ -n "$PORT_PIDS" ]; then
  PID_COUNT=$(echo "$PORT_PIDS" | wc -l | tr -d ' ')
  echo -e "${YELLOW}occupied (${PID_COUNT} process(es))${NC}"
  echo "$PORT_PIDS" | xargs kill 2>/dev/null || true
  if port_stays_busy "$DEV_PORT" 10; then
    echo -e "    ${RED}FAIL - port ${DEV_PORT} is still in use. Stop what uses it, then run pnpm dev:start again.${NC}" >&2
    exit 1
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
