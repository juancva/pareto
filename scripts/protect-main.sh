#!/usr/bin/env bash
set -euo pipefail

if [ $# -gt 0 ]; then
  echo "This script takes no arguments: it only protects main." >&2
  exit 2
fi

cd "$(dirname "$0")/.."

REPO=$(gh repo view --json nameWithOwner --jq .nameWithOwner)
RULESET="Protect main"
GITHUB_ACTIONS_APP=15368

if ! RULESET_ID=$(gh api "repos/$REPO/rulesets?includes_parents=false" --jq ".[] | select(.name == \"$RULESET\") | .id"); then
  echo "main of $REPO is not protected. A private repo needs GitHub Pro or Team for rulesets." >&2
  exit 1
fi

if [ -n "$RULESET_ID" ]; then
  METHOD=PUT ENDPOINT="repos/$REPO/rulesets/$RULESET_ID"
else
  METHOD=POST ENDPOINT="repos/$REPO/rulesets"
fi

gh api -X "$METHOD" "$ENDPOINT" --silent --input - <<JSON
{
  "name": "$RULESET",
  "target": "branch",
  "enforcement": "active",
  "conditions": { "ref_name": { "include": ["refs/heads/main"], "exclude": [] } },
  "rules": [
    { "type": "deletion" },
    { "type": "non_fast_forward" },
    {
      "type": "pull_request",
      "parameters": {
        "allowed_merge_methods": ["squash"],
        "dismiss_stale_reviews_on_push": false,
        "require_code_owner_review": false,
        "require_last_push_approval": false,
        "required_approving_review_count": 0,
        "required_review_thread_resolution": false
      }
    },
    {
      "type": "required_status_checks",
      "parameters": {
        "strict_required_status_checks_policy": false,
        "required_status_checks": [
          { "context": "Lint, Typecheck, Test, Build", "integration_id": $GITHUB_ACTIONS_APP },
          { "context": "Integration tests (local Supabase)", "integration_id": $GITHUB_ACTIONS_APP },
          { "context": "E2E tests (agent-browser)", "integration_id": $GITHUB_ACTIONS_APP }
        ]
      }
    }
  ]
}
JSON
echo "main of $REPO only takes a squash merge with green Web CI."

if gh api -X PATCH "repos/$REPO/code-scanning/default-setup" -f state=configured -f query_suite=default --silent; then
  echo "CodeQL setup requested."
else
  echo "CodeQL setup failed: see the error above. A private repo needs an organization with GitHub Code Security." >&2
fi
