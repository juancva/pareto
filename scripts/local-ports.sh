#!/usr/bin/env bash

PORT_SECTIONS='^[[](api|db|db[.]pooler|studio|local_smtp|analytics|edge_runtime)[]]'
PORT_LINE='^[[:space:]]*([a-z_]+_)?port[[:space:]]*=[[:space:]]*[0-9]+'

config_project_id() {
  sed -nE 's/^project_id = "([^"]+)".*/\1/p' "$1" | head -1
}

config_port() {
  awk -F'[[:space:]]*=[[:space:]]*' -v section="[$2]" -v key="$3" '
    /^\[/ { inside = ($0 == section); next }
    inside && $1 == key { print $2 + 0; exit }' "$1"
}

config_all_ports() {
  awk -F= -v sections="$PORT_SECTIONS" -v port_line="$PORT_LINE" '
    /^\[/ { inside = ($0 ~ sections); next }
    inside && $0 ~ port_line { print $2 + 0 }' "$1"
}

config_app_port() {
  sed -nE 's#^site_url = "https?://(127\.0\.0\.1|localhost):([0-9]+).*#\2#p' "$1" | head -1
}

config_email_hook_port() {
  sed -nE 's#^uri = "http://host\.docker\.internal:([0-9]+)/functions/v1/.*#\1#p' "$1" | head -1
}

print_unshifted_supabase_ports() {
  awk -F= -v api="$2" -v sections="$PORT_SECTIONS" -v port_line="$PORT_LINE" '
    /^\[/ { inside = ($0 ~ sections); next }
    !inside && $0 ~ port_line && $2 + 0 >= api - 1 && $2 + 0 <= api + 8 { print NR ": " $0 }' "$1"
}

shift_config_ports() {
  local config="$1" slot="$2"
  local api_port app_port unshifted shifted
  api_port=$(config_port "$config" api port)
  app_port=$(config_app_port "$config")
  if [ -z "$api_port" ] || [ -z "$app_port" ]; then
    echo "$config needs a port in [api] and a local site_url with a port in [auth]." >&2
    return 1
  fi

  unshifted=$(print_unshifted_supabase_ports "$config" "$api_port")
  if [ -n "$unshifted" ]; then
    echo "$config has a Supabase port in a section that scripts/local-ports.sh does not shift:" >&2
    echo "$unshifted" >&2
    return 1
  fi

  shifted=$(mktemp) || return 1
  awk -v offset="$((slot * 10))" -v sections="$PORT_SECTIONS" -v port_line="$PORT_LINE" '
    /^\[/ { inside = ($0 ~ sections) }
    inside && match($0, port_line) {
      rest = substr($0, RLENGTH + 1)
      declaration = substr($0, 1, RLENGTH)
      match(declaration, /[0-9]+$/)
      print substr(declaration, 1, RSTART - 1) (substr(declaration, RSTART) + offset) rest
      next
    }
    { print }' "$config" |
    sed -E \
      -e "s#(127\.0\.0\.1|localhost):${app_port}([^0-9]|\$)#\1:$((app_port + slot))\2#g" \
      -e "s#(host\.docker\.internal):[0-9]+(/functions/v1/)#\1:$((api_port + slot * 10))\2#g" \
      > "$shifted" || { rm -f "$shifted"; return 1; }
  cat "$shifted" > "$config"
  rm -f "$shifted"
}

print_local_addresses() {
  local app_port
  app_port=$(config_app_port "$1")
  echo "APP_PORT=${app_port}"
  echo "APP_URL=http://localhost:${app_port}"
  echo "SUPABASE_URL=http://127.0.0.1:$(config_port "$1" api port)"
  echo "MAILPIT_URL=http://127.0.0.1:$(config_port "$1" local_smtp port)"
  echo "MAILPIT_HOST=supabase_inbucket_$(config_project_id "$1")"
}

if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  set -euo pipefail
  print_local_addresses "$(dirname "$0")/../supabase/config.toml"
fi
