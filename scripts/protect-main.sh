#!/usr/bin/env bash
set -euo pipefail

if [[ $# -gt 0 && "$*" != --missing ]]; then
  echo "Usage: protect-main.sh [--missing]. It only protects main." >&2
  exit 2
fi

cd "$(dirname "$0")/.."

REPO=$(gh repo view --json nameWithOwner --jq .nameWithOwner)
RULESET="Protect main"
GITHUB_ACTIONS_APP=15368
TEMPLATE=$(
  cat <<JSON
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
        "required_review_thread_resolution": true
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
)

missing() {
  gh api "repos/$REPO/rules/branches/main" --paginate --slurp | jq -r --argjson template "$TEMPLATE" '
    (add // []) as $live
    | def rule(type; accepts): any($live[]; .type == type and (.parameters | accepts));
      (if rule("deletion"; true) then empty else "a block on deletion" end),
      (if rule("non_fast_forward"; true) then empty else "a block on force pushes" end),
      (if rule("pull_request"; true) then empty else "a pull request" end),
      (if rule("pull_request"; .required_review_thread_resolution) then empty else "resolved review threads" end),
      (if rule("pull_request"; .allowed_merge_methods == ["squash"]) then empty else "squash as the only merge" end),
      ($template.rules[].parameters.required_status_checks[]?
        | . as $check
        | if any($live[].parameters.required_status_checks[]?;
            .context == $check.context and .integration_id == $check.integration_id)
          then empty else .context end)'
}

if ! RULESET_ID=$(gh api "repos/$REPO/rulesets?includes_parents=false" --jq ".[] | select(.name == \"$RULESET\") | .id"); then
  echo "main of $REPO is not protected. A private repo needs GitHub Pro or Team for rulesets." >&2
  exit 1
fi

if [ -n "$RULESET_ID" ]; then
  METHOD=PUT ENDPOINT="repos/$REPO/rulesets/$RULESET_ID"
  LIVE=$(gh api "$ENDPOINT")
  if jq -e '.bypass_actors // [] | length > 0' <<< "$LIVE" >/dev/null; then
    echo "WARNING: some roles can skip every rule of main. Review them: https://github.com/$REPO/rules/$RULESET_ID" >&2
  fi
fi

if [[ $# -gt 0 ]]; then
  missing
  exit
fi

if [ -n "$RULESET_ID" ]; then
  OTHERS=$(jq -r '.conditions.ref_name.include - ["refs/heads/main", "~DEFAULT_BRANCH"] | join(", ")' <<< "$LIVE")
  if [ -n "$OTHERS" ]; then
    echo "\"$RULESET\" also covers $OTHERS, where Web CI never reports these checks. Give those branches their own ruleset first." >&2
    exit 1
  fi
  BODY=$(jq --argjson template "$TEMPLATE" '
    def old(type): first(.rules[] | select(.type == type) | .parameters) // {};
    . as $live
    | [$template.rules[].parameters.required_status_checks[]?] as $ours
    | old("pull_request") as $pull_request
    | old("required_status_checks") as $checks
    | $template
    | .bypass_actors = ($live.bypass_actors // [])
    | .rules |= map(
        if .type == "pull_request" then
          .parameters |= . + $pull_request + {allowed_merge_methods, required_review_thread_resolution}
        elif .type == "required_status_checks" then
          .parameters |= . + $checks + {required_status_checks: (.required_status_checks
            + [$checks.required_status_checks[]? | . as $check | select(any($ours[];
                .context == $check.context and ($check.integration_id // .integration_id) == .integration_id) | not)])}
        else . end)
    | .rules += [$live.rules[] | select(.type | IN($template.rules[].type) | not)]' <<< "$LIVE")
else
  METHOD=POST ENDPOINT="repos/$REPO/rulesets" BODY=$TEMPLATE
fi

gh api -X "$METHOD" "$ENDPOINT" --silent --input - <<< "$BODY"

STILL_MISSING=$(missing)
if [ -n "$STILL_MISSING" ]; then
  echo "GitHub took the ruleset, but main of $REPO still does not require:" >&2
  echo "$STILL_MISSING" >&2
  exit 1
fi
echo "main of $REPO only takes a squash merge with green Web CI and no open review thread."
