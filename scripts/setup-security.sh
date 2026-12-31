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

current=$(gh variable list --repo "$repo" --json name,value --jq '.[] | select(.name == "SECURITY_SCANS") | .value')
case "$current" in
  "") ;;
  semgrep|gitleaks|"semgrep gitleaks") echo "Already selected: $current" ;;
  *) echo "Review existing SECURITY_SCANS before setup." >&2; exit 1 ;;
esac

selected=""
choose_scanner() {
  local scan="$1" github_alternative="$2" question="$3"
  if [[ "$current" == *"$scan"* ]]; then
    if [[ "$github_alternative" == active ]] &&
      confirm "Remove $scan from Web CI? GitHub already does this check."; then return; fi
  elif [[ "$github_alternative" != none ]] || ! confirm "$question"; then
    return
  fi
  selected+="${selected:+ }$scan"
}

codeql=none
if jq -e '.visibility == "public" or .security_and_analysis.advanced_security.status == "enabled" or .security_and_analysis.code_security.status == "enabled"' <<< "$info" >/dev/null; then
  if state=$(gh api "$api/code-scanning/default-setup" --jq .state); then
    echo "CodeQL default setup: $state"
    if [[ "$state" == configured ]]; then
      codeql=active
    elif [[ "$state" == not-configured ]] &&
      confirm "Enable default CodeQL? Only proceed if there is no custom CodeQL workflow."; then
      gh api -X PATCH "$api/code-scanning/default-setup" -f state=configured --silent
      codeql=requested
      echo "CodeQL requested. Verify the first analysis in GitHub."
    fi
  fi
fi
choose_scanner semgrep "$codeql" "Use Semgrep CE in Web CI? Downloads registry rules, scans locally on the runner. Review findings before requiring CI."

push_protection=none
if jq -e '.security_and_analysis.secret_scanning_push_protection.status == "enabled"' <<< "$info" >/dev/null; then
  push_protection=active
  echo "GitHub push protection enabled."
elif jq -e '.visibility == "public" or .security_and_analysis.secret_scanning.status == "enabled"' <<< "$info" >/dev/null; then
  if confirm "Enable GitHub secret scanning and push protection?"; then
    gh api -X PATCH "$api" --input - --jq '.security_and_analysis.secret_scanning_push_protection.status' <<'JSON'
{"security_and_analysis":{"secret_scanning":{"status":"enabled"},"secret_scanning_push_protection":{"status":"enabled"}}}
JSON
    push_protection=requested
  fi
fi
choose_scanner gitleaks "$push_protection" "Use Gitleaks CLI in Web CI? It detects secrets after push. Run it locally before committing too."

if [[ "$selected" != "$current" ]] && confirm "Set Web CI scanners on $repo to ${selected:-none}?"; then
  if [[ -z "$selected" ]]; then
    gh variable delete SECURITY_SCANS --repo "$repo"
  else
    gh variable set SECURITY_SCANS --repo "$repo" --body "$selected"
    [[ $(gh variable get SECURITY_SCANS --repo "$repo") == "$selected" ]] ||
      { echo "Could not verify selected scanners." >&2; exit 1; }
  fi
fi

if [[ $(git config --local --get security.gitleaks || true) != true ]] &&
  confirm "Check staged files with Gitleaks before each local commit? Requires Docker and installed project hooks."; then
  git config --local security.gitleaks true
fi

if rules=$(gh api "$api/rules/branches/main" --paginate --slurp | jq -e 'add // []'); then
  required=$(sed -n 's/.*"context": "\([^"]*\)".*/\1/p' scripts/protect-main.sh | jq -R . | jq -s .)
  missing=$(jq -r --argjson required "$required" '
    (if any(.type == "pull_request") then empty else "a pull request" end),
    (if any(.parameters.required_review_thread_resolution?) then empty else "resolved review threads" end),
    ($required - [.[].parameters.required_status_checks[]?.context])[]' <<< "$rules")
  if [[ -z "$missing" ]]; then
    echo "main already requires a pull request, resolved review threads and all three Web CI results."
  else
    while read -r name; do echo "main does not require: $name"; done <<< "$missing"
    if confirm "Require a squash PR, resolved review threads and all three Web CI results for main? Other rules stay. Verify Actions can run first."; then
      GH_REPO="$repo" bash scripts/protect-main.sh
      gh api "$api/rules/branches/main" --jq '.[] | .parameters.required_status_checks[]?.context'
    fi
  fi
else
  echo "Could not verify branch rules. Check permissions and plan. Private enforcement needs Pro (personal) or Team or higher (organization)."
fi

echo "Verify each selected check on a PR to main. Rerun this setup to resume."
