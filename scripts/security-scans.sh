#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ $# == 0 ]]; then
  echo "Choose one or both: bash scripts/security-scans.sh semgrep gitleaks" >&2
  exit 2
fi

failed=0
for scan in "$@"; do
  case "$scan" in
    semgrep)
      docker run --rm -v "$PWD:/src:ro" -w /src \
        semgrep/semgrep:1.172.0@sha256:65dcd4408adda7c183a6b4550cb1e9b19f7f627a6fbb7e0559bd466bedc44d7b \
        semgrep scan --metrics=off --disable-version-check --config p/default --error --json . |
        jq -er 'if (.paths.scanned | length) == 0 then error("Semgrep scanned no files")
          elif (.errors | length) > 0 then error("Semgrep reported scanning errors")
          else "Scanned \(.paths.scanned | length) files", (.results[] | [.path, .start.line, .check_id] | @tsv) end' || failed=1
      ;;
    gitleaks)
      args=(--staged)
      if [[ "${GITHUB_ACTIONS:-}" == true ]]; then
        args=(--log-opts=HEAD)
        if [[ -n "${SCAN_BASE:-}" && ! "$SCAN_BASE" =~ ^0+$ ]]; then
          [[ "$SCAN_BASE" =~ ^[0-9a-f]{40}$ ]] || exit 2
          args=("--log-opts=$SCAN_BASE..HEAD")
        fi
      fi
      git_dir=$(git rev-parse --path-format=absolute --git-common-dir)
      docker run --rm --network none -v "$PWD:/src:ro" -v "$git_dir:$git_dir:ro" -w /src \
        -e GIT_CONFIG_COUNT=1 -e GIT_CONFIG_KEY_0=safe.directory -e GIT_CONFIG_VALUE_0=/src \
        zricethezav/gitleaks:v8.30.1@sha256:c00b6bd0aeb3071cbcb79009cb16a60dd9e0a7c60e2be9ab65d25e6bc8abbb7f \
        git --redact "${args[@]}" . || failed=1
      ;;
    *) echo "Unknown scanner: $scan" >&2; exit 2 ;;
  esac
done
exit "$failed"
