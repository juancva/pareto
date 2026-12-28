#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

TITLE="Before the first deploy"
REPO_URL=$(gh repo view --json url --jq .url)

ISSUE_TITLES=$(gh issue list --repo "$REPO_URL" --state all --limit 1000 --json title --jq '.[].title')
if grep -qxF "$TITLE" <<< "$ISSUE_TITLES"; then
  echo "The issue \"$TITLE\" already exists."
  exit 0
fi

for label in needs-triage needs-info ready-for-agent ready-for-human; do
  gh label create "$label" --repo "$REPO_URL" --force
done

DOCS_URL="$REPO_URL/blob/main/docs"

CHECKLIST_BOXES=$(awk -F ' *[|] *' -v url="$DOCS_URL/operations-sop/first-deploy-checklist.md" \
  '$2 ~ /^[0-9]+$/ { printf "- [ ] %s ([row %s](%s))\n", $3, $2, url }' \
  docs/operations-sop/first-deploy-checklist.md)

gh issue create --repo "$REPO_URL" --title "$TITLE" --body "Everything this project needs before other people can reach it. Each link opens the instructions.

- [ ] Connect the providers ([how]($DOCS_URL/fork-guide.md#connect-the-providers))
$CHECKLIST_BOXES
- [ ] Go through the release checklist ([how]($DOCS_URL/operations-sop/release-checklist.md))"
