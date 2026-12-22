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

is_valid_slot() { [[ "$1" =~ ^[0-9]$ ]]; }

# Returns 0 (true) if ANY of the slot's exposed Supabase ports are bound by a
# process OTHER than our own already-running container. Catches:
#   - other pareto worktrees on the same slot
#   - unrelated Supabase projects squatting the slot's port decade
#   - generic non-Supabase processes that grabbed any of those ports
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

# Returns 0 (true) if a sibling git worktree already pinned `slot` via its own
# supabase/config.toml marker. Race mitigation: if worktree A wrote the marker
# a millisecond before worktree B's detection, B reads it and skips.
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

# Strict /trees/ test: only true when the path is `.../trees/<name>` AND the
# parent dir is literally "trees". Avoids matching `~/work/trees/pareto` when
# the user happens to group repos under a "trees" parent directory.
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

  # `trees/phase-N-...` convention used by /start-wave.
  local phase_num
  phase_num=$(echo "$basename_root" | grep -oE '^phase-[0-9]+' | grep -oE '[0-9]+' | head -1 || true)
  if [ -n "$phase_num" ] && [ "$phase_num" -gt 0 ]; then
    echo "$((phase_num % 10))"
    return
  fi

  # Any trailing number in the basename (e.g. `feat-x-3`).
  local trailing_num
  trailing_num=$(echo "$basename_root" | grep -oE '[0-9]+$' || true)
  if [ -n "$trailing_num" ] && [ "$trailing_num" -gt 0 ]; then
    echo "$((trailing_num % 10))"
    return
  fi

  # Stable hash of basename -> slot 1-9 (slot 0 reserved for main).
  local hash_slot
  hash_slot=$(printf '%s' "$basename_root" | shasum 2>/dev/null | cut -c1-7 || true)
  if [[ ! "$hash_slot" =~ ^[0-9a-f]{7}$ ]]; then
    hash_slot="0000001"  # safe default when shasum is missing or empty
  fi
  echo "$(( (0x${hash_slot} % 9) + 1 ))"
}

detect_worktree_slot() {
  # 1. Explicit env override always wins, but MUST be a single digit 0-9.
  if [ -n "${SUPABASE_WORKTREE_SLOT:-}" ]; then
    if ! is_valid_slot "$SUPABASE_WORKTREE_SLOT"; then
      echo -e "${RED}SUPABASE_WORKTREE_SLOT=${SUPABASE_WORKTREE_SLOT} is invalid: must be a single digit 0-9.${NC}" >&2
      exit 1
    fi
    echo "$SUPABASE_WORKTREE_SLOT"
    return
  fi

  # 2. Idempotency: if config.toml already carries a slot marker, reuse it.
  if [ -f supabase/config.toml ]; then
    local existing
    existing=$(head -1 supabase/config.toml 2>/dev/null | grep -oE 'WORKTREE_SLOT=[0-9]+' | grep -oE '[0-9]+' || true)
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

  # 4. First-run collision avoidance: walk slots starting at candidate, skipping
  #    any taken by another running Supabase project OR pinned via another
  #    worktree's config.toml marker (TOCTOU race mitigation).
  local s i
  for i in $(seq 0 8); do
    s=$(( ((candidate - 1 + i) % 9) + 1 ))
    if ! slot_in_use_by_other "$s" && ! slot_pinned_by_sibling_worktree "$s"; then
      echo "$s"
      return
    fi
  done

  # All slots 1-9 taken. Refuse rather than silently colliding.
  echo -e "${RED}All Supabase local slots 1-9 are occupied or pinned.${NC}" >&2
  echo -e "${YELLOW}Stop an unused worktree with: supabase stop --project-id pareto-N${NC}" >&2
  echo -e "${YELLOW}Or pin a free slot with: SUPABASE_WORKTREE_SLOT=N in apps/web/.env.local${NC}" >&2
  exit 1
}

WORKTREE_SLOT=$(detect_worktree_slot)
export SUPABASE_WORKTREE_SLOT="$WORKTREE_SLOT"

# Apply slot offset to supabase/config.toml when running in a non-zero slot.
# Atomic: marker + sed happen on a temp file, single mv into place. SIGINT
# mid-rewrite cannot leave a partial file. Then `git update-index
# --skip-worktree` keeps the offset out of commits; we VERIFY it applied so a
# silent git failure cannot let the offset leak into a future `git add`.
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

  # Write to a temp file FIRST so SIGINT mid-rewrite cannot corrupt config.toml.
  local tmp
  tmp=$(mktemp) || { echo -e "${RED}mktemp failed${NC}" >&2; exit 1; }
  trap 'rm -f "$tmp"' EXIT INT TERM

  printf '%s\n' "$marker" > "$tmp"
  cat "$config" >> "$tmp"

  # Section-scoped sed: only touch the matching line inside each target
  # section. The range `/^\[section\]/,/^\[/` ends at the next line starting
  # with `[`, which closes at the first subsection (e.g. `[api.tls]` closes
  # the `[api]` range). All currently-targeted ports sit ABOVE their first
  # subsection. If a future Supabase CLI release reorders this file, the
  # post-rewrite assertion below will catch the drift loudly.
  sedi -E "/^\[api\]/,/^\[/ s/^port = ${base_api}$/port = $((base_api + offset))/" "$tmp"
  sedi -E "/^\[db\]/,/^\[/ s/^port = ${base_db}$/port = $((base_db + offset))/" "$tmp"
  sedi -E "/^\[db\]/,/^\[/ s/^shadow_port = ${base_shadow}$/shadow_port = $((base_shadow + offset))/" "$tmp"
  sedi -E "/^\[db.pooler\]/,/^\[/ s/^port = ${base_pooler}$/port = $((base_pooler + offset))/" "$tmp"
  sedi -E "/^\[studio\]/,/^\[/ s/^port = ${base_studio}$/port = $((base_studio + offset))/" "$tmp"
  sedi -E "/^\[local_smtp\]/,/^\[/ s/^port = ${base_inbucket}$/port = $((base_inbucket + offset))/" "$tmp"
  sedi -E "/^\[analytics\]/,/^\[/ s/^port = ${base_analytics}$/port = $((base_analytics + offset))/" "$tmp"
  sedi -E "/^\[edge_runtime\]/,/^\[/ s/^inspector_port = ${base_inspector}$/inspector_port = $((base_inspector + offset))/" "$tmp"
  sedi -E "s/^project_id = \"([^\"]+)\"$/project_id = \"\1-${slot}\"/" "$tmp"

  # Assert every `port` / `shadow_port` / `inspector_port` line falls in the
  # expected decade. If Supabase added a new port we did not rewrite, we want
  # to know NOW, not at a silent cross-slot collision later.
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

  # Atomic swap. SIGINT before this point keeps the original intact.
  mv "$tmp" "$config"
  trap - EXIT INT TERM

  # Hide from git so the offset never lands in a commit. VERIFY the bit set:
  # a silent failure here would let the offset leak into `git add .` later.
  if ! git update-index --skip-worktree "$config" 2>/dev/null; then
    echo -e "    ${YELLOW}WARNING: git update-index --skip-worktree FAILED on $config.${NC}" >&2
    echo -e "    ${YELLOW}Avoid 'git add .' from this worktree, or run:${NC}" >&2
    echo -e "    ${YELLOW}  git checkout supabase/config.toml${NC}" >&2
    echo -e "    ${YELLOW}before committing.${NC}" >&2
  fi
}

# Slot 0 contamination guard: even when slot resolves to 0, a previous bad run
# could have left a marker pinning a non-zero slot. Refuse before proceeding.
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
# Default DEV_PORT offsets by slot so parallel Next.js servers do not clash.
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

# 2. Ensure supabase/functions/.env exists and source it into the shell.
#
# WHY: The Supabase bundled edge_runtime and GoTrue both read function env vars
# from the SHELL ENVIRONMENT present at `supabase start` time, NOT from
# supabase/functions/.env directly. GoTrue uses env(SEND_EMAIL_HOOK_SECRET) for
# its config.toml `[auth.hook.send_email] secrets` interpolation, and the edge
# runtime injects all shell-exported vars into the function container at start.
# Without sourcing here, GoTrue signs with an empty/mismatched secret and every
# auth email fails silently. (Finding from B4 E2E testing, 2026-06-02.)
echo -n "  Function env ........... "
FUNCTIONS_ENV="supabase/functions/.env"
if [ ! -f "$FUNCTIONS_ENV" ]; then
  # Generate a fresh Webhook secret in v1,whsec_... format (Supabase standard).
  # 40 URL-safe base64 chars gives 240 bits of entropy — sufficient for HMAC-SHA256.
  GENERATED_SECRET="v1,whsec_$(openssl rand -base64 32 | tr -d '=+/' | cut -c1-40)"

  # Derive RESEND_FROM_EMAIL from apps/web/.env.local if present.
  DERIVED_FROM_EMAIL=""
  if [ -f "apps/web/.env.local" ]; then
    DERIVED_FROM_EMAIL=$(grep -E '^RESEND_FROM_EMAIL=' apps/web/.env.local | cut -d'=' -f2- | tr -d '"' || true)
  fi

  if [ -f "supabase/functions/.env.example" ]; then
    # Substitute the placeholder secret with the generated one.
    sed "s|v1,whsec_REPLACE_ME|${GENERATED_SECRET}|g" supabase/functions/.env.example > "$FUNCTIONS_ENV"
    # Patch RESEND_FROM_EMAIL if we found it and the file has a placeholder.
    if [ -n "$DERIVED_FROM_EMAIL" ] && grep -q 'RESEND_FROM_EMAIL=' "$FUNCTIONS_ENV" 2>/dev/null; then
      sedi "s|RESEND_FROM_EMAIL=.*|RESEND_FROM_EMAIL=${DERIVED_FROM_EMAIL}|" "$FUNCTIONS_ENV"
    fi
  else
    # No example file: write minimal defaults.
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

# Source function env into the shell so GoTrue's config.toml interpolation and
# the edge runtime container inherit every var (especially SEND_EMAIL_HOOK_SECRET).
# `set -a` auto-exports every variable defined until `set +a`.
# Lines starting with '#' are comments and are silently ignored by `source`.
# shellcheck disable=SC1090
set -a
# `|| true` prevents set -e from aborting on parse errors in user-added comments.
source "$FUNCTIONS_ENV" || true
set +a

# 3. Start Supabase
echo -n "  Supabase local ......... "
# Check if THIS project's Supabase is running (not just any Supabase instance).
# `supabase status` returns OK for any running instance, which would mask port conflicts.
if docker ps --format '{{.Names}}' | grep -q "^supabase_db_${PROJECT_NAME}$"; then
  echo -e "${GREEN}OK - running${NC}"
else
  echo -e "${YELLOW}starting...${NC}"
  # Bake auth email templates BEFORE `supabase start` parses config.toml.
  # config.toml [auth.email.template.*] points at supabase/templates/*.html,
  # which are gitignored (baked from *.html.tmpl). On a fresh checkout those
  # .html do not exist and `supabase start` fails with "confirmation.html: no
  # such file". Bake with local-default brand here; /setup-providers re-bakes
  # from real app_settings at install (ADR-0110, email-activation).
  if [ -f .claude/skills/setup-providers/scripts/build-auth-templates.sh ]; then
    bash .claude/skills/setup-providers/scripts/build-auth-templates.sh "Pareto" "support@example.com" > /dev/null 2>&1 \
      || echo -e "    ${YELLOW}WARN - auth template bake skipped; 'supabase start' may fail on config parse${NC}"
  fi
  # Clean up zombie state from previous failed starts (this project only)
  supabase stop --project-id "$PROJECT_NAME" > /dev/null 2>&1 || true
  sleep 2
  # Our own containers are down now, so a listener here belongs to someone else.
  # Fail instead of stopping it: it may be another project's work in progress.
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

# 3.1. Health-check: confirm the send-email-hook function is served and reachable.
#
# Mitigates a startup race (GH#29270) where the edge runtime registers the
# function asynchronously after `supabase start` reports success. A 401
# (bad-signature response) or 400 confirms the function is alive and performing
# JWT/HMAC verification — the expected response when hitting it without a valid
# GoTrue-signed payload. A 404 or 000 means the function is not yet registered.
# Only runs when supabase/functions/send-email-hook/ exists (skip for forks
# that have not yet implemented the hook).
if [ -d "supabase/functions/send-email-hook" ]; then
  API_PORT=$(grep -A5 '^\[api\]' supabase/config.toml | grep -E '^\s*port\s*=' | head -1 | grep -oE '[0-9]+' || echo "54321")
  HOOK_URL="http://127.0.0.1:${API_PORT}/functions/v1/send-email-hook"
  echo -n "  send-email-hook ........ "
  for i in $(seq 1 10); do
    code=$(curl -s -o /dev/null -w "%{http_code}" -X POST "$HOOK_URL" 2>/dev/null || echo "000")
    # 401 = alive, verifying signature. 400 = alive, bad request body. Both mean the function is up.
    if [ "$code" = "401" ] || [ "$code" = "400" ]; then
      echo -e "${GREEN}OK ($code)${NC}"
      break
    fi
    # 404 on functions gateway typically means function not yet registered.
    if [ "$i" = "10" ]; then
      echo -e "${YELLOW}timeout (last=${code}) — auth emails may fail on first send${NC}"
      echo -e "    ${YELLOW}If this persists, run: supabase functions serve send-email-hook${NC}"
    fi
    sleep 1
  done
  unset API_PORT HOOK_URL
fi

# 3.2. Check apps/web/.env.local and auto-inject Supabase keys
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
# Supabase is migrating the env names ANON_KEY/SERVICE_ROLE_KEY (legacy JWT) to
# PUBLISHABLE_KEY/SECRET_KEY (sb_publishable_/sb_secret_). The CLI emits both
# today; reading only the legacy names would silently skip injection once they
# are dropped. Prefer the new names, fall back to legacy. ANON_KEY/SERVICE_ROLE_KEY
# below hold the RESOLVED values so the gate + injection lines stay unchanged.
ANON_KEY=$(echo "$SUPABASE_ENV" | grep '^PUBLISHABLE_KEY=' | cut -d'=' -f2-)
[ -z "$ANON_KEY" ] && ANON_KEY=$(echo "$SUPABASE_ENV" | grep '^ANON_KEY=' | cut -d'=' -f2-)
SERVICE_ROLE_KEY=$(echo "$SUPABASE_ENV" | grep '^SECRET_KEY=' | cut -d'=' -f2-)
[ -z "$SERVICE_ROLE_KEY" ] && SERVICE_ROLE_KEY=$(echo "$SUPABASE_ENV" | grep '^SERVICE_ROLE_KEY=' | cut -d'=' -f2-)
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

# 4. Free dev port if occupied
echo -n "  Port ${DEV_PORT} .............. "
# Listeners only: a plain port match also returns browsers connected to it.
PORT_PIDS=$(lsof -ti:"${DEV_PORT}" -sTCP:LISTEN 2>/dev/null || true)
for pid in $PORT_PIDS; do
  # Only free the port from this repo's own dev server.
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

# 5. Start Next.js
echo ""
echo "========================================="
echo -e "  ${GREEN}Starting Next.js dev server...${NC}"
echo "========================================="
echo ""
PORT=${DEV_PORT} pnpm --filter @repo/web dev
