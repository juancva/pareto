#!/usr/bin/env bash
# Lints the file an agent just edited, so a violation is fixed while its context is fresh.
# Exit 2 returns the errors to the agent. The commit hook and CI stay the authority.
set -uo pipefail

file=$(node -p 'JSON.parse(require("fs").readFileSync(0, "utf8")).tool_input?.file_path ?? ""')
root="${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel)}"

case "$file" in
  "$root"/*.ts | "$root"/*.tsx | "$root"/*.js | "$root"/*.mjs) ;;
  *) exit 0 ;;
esac
[ -f "$file" ] && [ -x "$root/node_modules/.bin/eslint" ] || exit 0

cd "$root" || exit 0
errors=$(node_modules/.bin/eslint --quiet --no-warn-ignored --pass-on-unpruned-suppressions "$file" 2>&1) && exit 0
printf '%s\nSize and branching limits: split by concept, not by line count.\n' "$errors" >&2
exit 2
