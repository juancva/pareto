#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

REPO_URL=$(gh repo view --json url --jq .url)
DOCS_URL="$REPO_URL/blob/main/docs"

CHECKLIST_BOXES=$(awk -F ' *[|] *' -v url="$DOCS_URL/operations-sop/pre-fork-security-checklist.md" \
  '$2 ~ /^[0-9]+$/ { printf "- [ ] %s ([row %s](%s))\n", $3, $2, url }' \
  docs/operations-sop/pre-fork-security-checklist.md)

gh issue create --repo "$REPO_URL" --title "Before the first deploy" --body "Everything this project needs before other people can reach it. Each link opens the instructions.

- [ ] Connect the providers ([how]($DOCS_URL/fork-guide.md#connect-the-providers))
$CHECKLIST_BOXES
- [ ] Go through the release checklist ([how]($DOCS_URL/operations-sop/release-checklist.md))"
