#!/usr/bin/env bash

config_project_id() {
  sed -nE -e '/^\[/q' -e 's/^project_id = "([^"]+)".*/\1/p' "$1"
}

LONGEST_PROJECT_ID=38

assert_project_id_is_kept_by_supabase() {
  local what="$1" id="$2"
  if [ "${#id}" -gt "$LONGEST_PROJECT_ID" ]; then
    echo "The $what \"$id\" has ${#id} characters. Shorten it to $LONGEST_PROJECT_ID or fewer: Supabase cuts ids at 40, so the -N of a worktree would be lost and it would share the database of the main checkout." >&2
    return 1
  fi
  if ! [[ "$id" =~ ^[a-zA-Z0-9][a-zA-Z0-9_.-]*$ ]]; then
    echo "The $what \"$id\" must start with a letter or digit and use only letters, digits, '_', '.' and '-': Supabase renames any other, and its database would not be found." >&2
    return 1
  fi
}

config_port() {
  awk -F'[[:space:]]*=[[:space:]]*' -v section="[$2]" -v key="$3" '
    /^\[/ { inside = ($0 == section); next }
    inside && $1 == key { print $2 + 0; exit }' "$1"
}

config_all_ports() {
  awk -F= -v api="$(config_port "$1" api port)" '
    $0 !~ /^[[:space:]]*[a-z0-9_]*port[[:space:]]*=[[:space:]]*[0-9]/ { next }
    $1 ~ /inspector_port/ || ($2 + 0 >= api - 1 && $2 + 0 <= api + 8) { print $2 + 0 }' "$1"
}

config_app_port() {
  sed -nE 's#^site_url = "https?://(127\.0\.0\.1|localhost):([0-9]+).*#\2#p' "$1" | head -1
}

config_email_hook_port() {
  sed -nE 's#^uri = "http://host\.docker\.internal:([0-9]+)/functions/v1/.*#\1#p' "$1" | head -1
}

shift_config_ports() {
  local config="$1" slot="$2"
  local api_port app_port port shifted
  api_port=$(config_port "$config" api port)
  app_port=$(config_app_port "$config")
  if [ -z "$api_port" ] || [ -z "$app_port" ]; then
    echo "$config needs a port in [api] and a local site_url with a port in [auth]." >&2
    return 1
  fi

  local edits=(
    -e "s#(127\.0\.0\.1|localhost):${app_port}([^0-9]|\$)#\1:$((app_port + slot))\2#g"
    -e "s#(host\.docker\.internal):[0-9]+(/functions/v1/)#\1:$((api_port + slot * 10))\2#g"
  )
  for port in $(config_all_ports "$config"); do
    edits+=(-e "s/^([[:space:]]*[a-z0-9_]*port[[:space:]]*=[[:space:]]*)${port}([^0-9]|\$)/\1$((port + slot * 10))\2/")
  done

  shifted=$(mktemp) || return 1
  sed -E "${edits[@]}" "$config" > "$shifted" || { rm -f "$shifted"; return 1; }
  cat "$shifted" > "$config"
  rm -f "$shifted"
}

config_main_ports() {
  echo "API $(config_port "$1" api port), app $(config_app_port "$1"), email hook $(config_email_hook_port "$1")"
}

print_local_addresses() {
  local project_id app_port api_port mailpit_port
  project_id=$(config_project_id "$1")
  app_port=$(config_app_port "$1")
  api_port=$(config_port "$1" api port)
  mailpit_port=$(config_port "$1" local_smtp port)

  local missing=""
  [ -n "$app_port" ] || missing+=" APP_PORT (a local site_url with a port in [auth]);"
  [ -n "$api_port" ] || missing+=" SUPABASE_URL (port in [api]);"
  [ -n "$mailpit_port" ] || missing+=" MAILPIT_URL (port in [local_smtp]);"
  [ -n "$project_id" ] || missing+=" MAILPIT_HOST (project_id);"
  if [ -n "$missing" ]; then
    echo "$1 does not give:$missing" >&2
    return 1
  fi

  echo "APP_PORT=${app_port}"
  echo "APP_URL=http://localhost:${app_port}"
  echo "SUPABASE_URL=http://127.0.0.1:${api_port}"
  echo "MAILPIT_URL=http://127.0.0.1:${mailpit_port}"
  echo "MAILPIT_HOST=supabase_inbucket_${project_id}"
}

is_linked_worktree() {
  local git_dir common_dir
  git_dir=$(git rev-parse --git-dir 2>/dev/null) || return 1
  common_dir=$(git rev-parse --git-common-dir)
  [ ! "$git_dir" -ef "$common_dir" ]
}

assert_own_database() {
  if is_linked_worktree && ! head -1 "$1" | grep -q '^# WORKTREE_SLOT=[1-9] '; then
    echo "This worktree has no slot yet, so $1 points at the database of the main checkout. Run pnpm dev:start here first." >&2
    return 1
  fi
}

if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  set -euo pipefail
  cd "$(dirname "$0")/.."
  if [ "${1:-}" = "--own-database" ]; then assert_own_database supabase/config.toml; fi
  print_local_addresses supabase/config.toml
fi
