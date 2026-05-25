#!/usr/bin/env bash
# Verify required CLIs are installed before any mutation.
# Exit 0 if all present; exit 1 if any missing (prints OS-specific install commands).
# Make executable: chmod +x scripts/prereqs.sh

set -euo pipefail

missing=()
os="$(uname -s)"

check_cli() {
  local name="$1"
  if ! command -v "$name" >/dev/null 2>&1; then
    missing+=("$name")
    return 1
  fi
  return 0
}

check_cli supabase || true
check_cli vercel   || true
check_cli jq       || true
check_cli curl     || true

if [ "${#missing[@]}" -eq 0 ]; then
  echo "[OK] All prerequisites met (supabase, vercel, jq, curl)."
  exit 0
fi

echo "[FAIL] Missing CLIs: ${missing[*]}"
echo ""
echo "Install commands:"
for cli in "${missing[@]}"; do
  case "$cli" in
    supabase)
      if [ "$os" = "Darwin" ]; then
        echo "  supabase: brew install supabase/tap/supabase"
      else
        echo "  supabase: see https://supabase.com/docs/guides/local-development/cli/getting-started"
      fi
      ;;
    vercel)
      echo "  vercel:   npm i -g vercel  (or: pnpm add -g vercel)"
      ;;
    jq)
      if [ "$os" = "Darwin" ]; then
        echo "  jq:       brew install jq"
      else
        echo "  jq:       apt-get install -y jq   (or your distro package manager)"
      fi
      ;;
    curl)
      if [ "$os" = "Darwin" ]; then
        echo "  curl:     usually preinstalled on macOS; reinstall with: brew install curl"
      else
        echo "  curl:     apt-get install -y curl"
      fi
      ;;
  esac
done

echo ""
echo "Re-run /setup-providers after installing the missing tools."
exit 1
