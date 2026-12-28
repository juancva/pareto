#!/usr/bin/env bash
set -uo pipefail

file=$(node -p 'JSON.parse(require("fs").readFileSync(0, "utf8")).tool_input?.file_path ?? ""')
root="${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel)}"

case "$file" in
  "$root"/*.ts | "$root"/*.tsx | "$root"/*.mts | "$root"/*.js | "$root"/*.mjs) ;;
  *) exit 0 ;;
esac
[ -f "$file" ] && [ -x "$root/node_modules/.bin/oxlint" ] || exit 0

cd "$root" || exit 0
errors=$(node_modules/.bin/oxlint --disable-nested-config --no-error-on-unmatched-pattern "$file" 2>&1) && exit 0
printf '%s\nSize and branching limits: split by concept, not by line count.\n' "$errors" >&2
exit 2
