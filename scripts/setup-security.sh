#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

confirm() {
  local answer
  read -r -p "$1 [y/N] " answer && [[ "$answer" == y || "$answer" == Y ]]
}

repo=$(gh repo view --json nameWithOwner --jq .nameWithOwner)
api="repos/$repo"
info=$(gh api "$api")
jq -e --arg repo "$repo" '.full_name == $repo and .default_branch == "main" and .permissions.admin' <<< "$info" >/dev/null ||
  { echo "Check repository, main branch and admin access before setup." >&2; exit 1; }

jq -r '"Review \(.full_name) (\(.owner.type), \(.visibility)). Local tests work on every plan."' <<< "$info"
echo "Keep GitHub runners until a measured comparison justifies switching."
if [[ ! -t 0 || ! -t 1 ]]; then
  echo "Pending owner approval. Run bash scripts/setup-security.sh interactively."
  exit 0
fi

alerts=false
if gh api "$api/vulnerability-alerts" --silent 2>/dev/null; then
  alerts=true
elif confirm "Could not confirm Dependabot alerts. Enable them on $repo?"; then
  gh api -X PUT "$api/vulnerability-alerts" --silent
  gh api "$api/vulnerability-alerts" --silent
  alerts=true
fi
if $alerts; then
  fixes=$(gh api "$api/automated-security-fixes" --jq .enabled)
  if [[ "$fixes" == false ]] && confirm "Allow Dependabot to propose security fixes against main?"; then
    gh api -X PUT "$api/automated-security-fixes" --silent
    gh api "$api/automated-security-fixes" --jq '"Security updates enabled: \(.enabled)"'
  fi
fi

scans=()
current=$(gh variable list --repo "$repo" --json name,value --jq '.[] | select(.name == "SECURITY_SCANS") | .value')
case "$current" in
  "") ;;
  semgrep|gitleaks|"semgrep gitleaks") echo "Already selected: $current" ;;
  *) echo "Review existing SECURITY_SCANS before setup." >&2; exit 1 ;;
esac
if jq -e '.visibility == "public" or .security_and_analysis.advanced_security.status == "enabled" or .security_and_analysis.code_security.status == "enabled"' <<< "$info" >/dev/null; then
  if state=$(gh api "$api/code-scanning/default-setup" --jq .state); then
    echo "CodeQL default setup: $state"
    if [[ "$state" == not-configured ]] &&
      confirm "Enable default CodeQL? Only proceed if there is no custom CodeQL workflow."; then
      gh api -X PATCH "$api/code-scanning/default-setup" -f state=configured --silent
      echo "CodeQL requested. Verify the first analysis in GitHub."
    fi
  fi
elif [[ "$current" == *semgrep* ]] || confirm "Use Semgrep CE in Web CI? Downloads registry rules, scans locally on the runner. Review findings before requiring CI."; then
  scans+=(semgrep)
fi

if jq -e '.security_and_analysis.secret_scanning_push_protection.status == "enabled"' <<< "$info" >/dev/null; then
  echo "GitHub push protection enabled."
elif jq -e '.visibility == "public" or .security_and_analysis.secret_scanning.status == "enabled"' <<< "$info" >/dev/null; then
  if confirm "Enable GitHub secret scanning and push protection?"; then
    gh api -X PATCH "$api" --input - --jq '.security_and_analysis.secret_scanning_push_protection.status' <<'JSON'
{"security_and_analysis":{"secret_scanning":{"status":"enabled"},"secret_scanning_push_protection":{"status":"enabled"}}}
JSON
  fi
elif [[ "$current" == *gitleaks* ]] || confirm "Use Gitleaks CLI in Web CI? It detects secrets after push. Run it locally before committing too."; then
  scans+=(gitleaks)
fi

if (( ${#scans[@]} )) && [[ "${scans[*]}" != "$current" ]]; then
  if confirm "Set Web CI scanners on $repo to ${scans[*]}?"; then
    gh variable set SECURITY_SCANS --repo "$repo" --body "${scans[*]}"
    [[ $(gh variable get SECURITY_SCANS --repo "$repo") == "${scans[*]}" ]] ||
      { echo "Could not verify selected scanners." >&2; exit 1; }
  fi
fi

if [[ $(git config --local --get security.gitleaks || true) != true ]] &&
  confirm "Check staged files with Gitleaks before each local commit? Requires Docker and installed project hooks."; then
  git config --local security.gitleaks true
fi

if rules=$(gh api "$api/rules/branches/main" --paginate --slurp | jq -e 'add // []'); then
  if jq -e 'any(.type == "required_status_checks" or .type == "pull_request")' <<< "$rules" >/dev/null; then
    echo "Existing branch rules preserved. Check the required names against a real PR."
    jq -r '.[] | .parameters.required_status_checks[]?.context' <<< "$rules"
  elif [[ $(gh api "$api/rulesets?includes_parents=false" --jq '[.[] | select(.name == "Protect main")] | length') == 0 ]] &&
    confirm "Require a squash PR and all three Web CI results for main? Verify Actions can run first."; then
    GH_REPO="$repo" bash scripts/protect-main.sh
    gh api "$api/rules/branches/main" --jq '.[] | .parameters.required_status_checks[]?.context'
  fi
else
  echo "Could not verify branch rules. Check permissions and plan. Private enforcement needs Pro (personal) or Team or higher (organization)."
fi

echo "Verify each selected check on a PR to main. Rerun this setup to resume."
