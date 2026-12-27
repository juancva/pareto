#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
EF_ENV="$ROOT/supabase/functions/.env"
mode="$(grep -E '^LOCAL_EMAIL_CAPTURE=' "$EF_ENV" 2>/dev/null | head -1 | cut -d= -f2 || echo "")"

if [ "$mode" != "true" ]; then
  echo "✗ e2e needs Mailpit capture (LOCAL_EMAIL_CAPTURE=true), found '${mode:-unset}'."
  echo "  The email-link specs poll Mailpit; in Resend mode mail goes to a real inbox and"
  echo "  Mailpit stays empty, so they time out. Fix:"
  echo "      pnpm email:mailpit    # flips the mode + restarts Supabase (~1 min)"
  echo "  Then re-run: pnpm test:e2e"
  exit 1
fi
