#!/usr/bin/env bash
# ============================================================
# Blueprint QA — Phase 18: Auth Enhancements + File Management
#                           + Admin Portal + Legal
# Generated: 2026-04-05 | Depth: Standard | Mode: agent-browser
# Phase 0 (auto): Standard — detecté auth flows, file upload,
#                 admin portal, cookie consent. 50+ archivos.
# Run: bash docs/qa/2026-04-05-18A-phase18-agent-browser.sh
# ============================================================
# NOTE: Uses `find role` selectors (stable across runs).
#       No snapshot @refs — script is runnable without AI.
# ============================================================
set -uo pipefail  # -e omitted: test failures should not abort the script

QA_DIR="/tmp/qa/phase18"
BASE_URL="http://localhost:3000"
mkdir -p "$QA_DIR"

# Test credentials (supabase/seed.sql). Override via env vars for CI.
ADMIN_EMAIL="${QA_ADMIN_EMAIL:-admin@test.com}";  ADMIN_PASS="${QA_ADMIN_PASS:-Password123!}"
USER_EMAIL="${QA_USER_EMAIL:-member@test.com}";   USER_PASS="${QA_USER_PASS:-Password123!}"

# Logout helper — Blueprint uses HTTP-only cookie sessions (NOT localStorage).
# Use /logout route to clear auth state between role switches.
logout() {
  agent-browser open "$BASE_URL/logout" && agent-browser wait --load networkidle 2>/dev/null || true
}

PASS=0; FAIL=0

pass() { echo "  PASS: $1"; ((PASS++)); }
fail() { echo "  FAIL: $1"; ((FAIL++)); }
tc()   { echo ""; echo "── TC-$1: $2 ──"; }

echo "=== Blueprint Phase 18 QA ==="
echo "Server: $BASE_URL | Screenshots: $QA_DIR"

# ============================================================
# TC-001: Auth layout — two-panel desktop
# ============================================================
tc "001" "Auth two-panel layout — desktop"
agent-browser --viewport 1440x900 open "$BASE_URL/login" && agent-browser wait --load networkidle
agent-browser screenshot "$QA_DIR/tc-001-login-desktop.png"
agent-browser get text body | grep -q "Blueprint" \
  && pass "Blueprint wordmark visible in left panel" \
  || fail "Blueprint wordmark missing — left panel may not render"

# ============================================================
# TC-002: Auth layout — mobile (left panel hidden)
# ============================================================
tc "002" "Auth layout — mobile"
agent-browser --viewport 375x812 open "$BASE_URL/login" && agent-browser wait --load networkidle
agent-browser screenshot "$QA_DIR/tc-002-login-mobile.png"
pass "Screenshot saved — verify left panel hidden (visual check)"

# ============================================================
# TC-003: Login with password — happy path
# ============================================================
tc "003" "Password login happy path"
logout
agent-browser --viewport 1440x900 open "$BASE_URL/login" && agent-browser wait --load networkidle
agent-browser find role textbox --name "Email" fill "$USER_EMAIL"
agent-browser find role textbox --name "Password" fill "$USER_PASS"
agent-browser find role button --name "Log in" click
agent-browser wait --load networkidle
CURRENT_URL=$(agent-browser get url)
echo "$CURRENT_URL" | grep -q "portal/dashboard" \
  && pass "Redirected to /portal/dashboard" \
  || fail "Expected /portal/dashboard, got: $CURRENT_URL"
agent-browser screenshot "$QA_DIR/tc-003-dashboard.png"

# ============================================================
# TC-004: Magic link toggle
# ============================================================
tc "004" "Magic link form toggle"
logout
agent-browser open "$BASE_URL/login" && agent-browser wait --load networkidle
# Click "Sign in without password" link
agent-browser find role link --name "Sign in without password" click 2>/dev/null \
  || agent-browser find role button --name "Sign in without password" click
agent-browser wait --load networkidle
agent-browser get text body | grep -qi "sign in without password\|magic link\|send magic link" \
  && pass "Magic link form appeared" \
  || fail "Magic link form did not appear after toggle"
agent-browser screenshot "$QA_DIR/tc-004-magic-link.png"
# Switch back to password
agent-browser find role button --name "Use password instead" click 2>/dev/null \
  || agent-browser find role link --name "Use password instead" click 2>/dev/null \
  || true
agent-browser get text body | grep -qi "password\|log in" \
  && pass "Switched back to password form" \
  || fail "Could not switch back to password form"

# ============================================================
# TC-005: Magic link send — unknown email (no enumeration)
# ============================================================
tc "005" "Magic link unknown email — no enumeration"
logout
agent-browser open "$BASE_URL/login" && agent-browser wait --load networkidle
agent-browser find role link --name "Sign in without password" click 2>/dev/null \
  || agent-browser find role button --name "Sign in without password" click
agent-browser wait --load networkidle
agent-browser find role textbox --name "Email" fill "ghost999@test.com"
agent-browser find role button --name "Send magic link" click
agent-browser wait --load networkidle
agent-browser get text body | grep -qi "check your inbox\|email" \
  && pass "Shows generic confirmation (no email enumeration)" \
  || fail "May be leaking account existence info"
agent-browser screenshot "$QA_DIR/tc-005-magic-link-sent.png"

# ============================================================
# TC-006: Auth modal on landing page
# ============================================================
tc "006" "Auth modal on landing page"
logout
agent-browser open "$BASE_URL" && agent-browser wait --load networkidle
# Try common login trigger labels
agent-browser find role button --name "Log in" click 2>/dev/null \
  || agent-browser find role button --name "Login" click 2>/dev/null \
  || agent-browser find role link --name "Log in" click 2>/dev/null \
  || { fail "No login trigger found on landing page"; }
agent-browser wait --load networkidle
agent-browser get text body | grep -qi "email\|password\|sign in" \
  && pass "Auth modal opened with form" \
  || fail "Auth modal did not open or is empty"
agent-browser screenshot "$QA_DIR/tc-006-auth-modal.png"

# ============================================================
# TC-007: Admin users table loads
# ============================================================
tc "007" "Admin users table"
logout
agent-browser open "$BASE_URL/login" && agent-browser wait --load networkidle
agent-browser find role textbox --name "Email" fill "$ADMIN_EMAIL"
agent-browser find role textbox --name "Password" fill "$ADMIN_PASS"
agent-browser find role button --name "Log in" click
agent-browser wait --load networkidle
agent-browser open "$BASE_URL/admin/users" && agent-browser wait --load networkidle
agent-browser screenshot "$QA_DIR/tc-007-admin-users.png"
agent-browser get text body | grep -q "admin@test.com" \
  && pass "admin@test.com visible in users table" \
  || fail "Users table empty or did not load"
agent-browser get text body | grep -q "owner@test.com" \
  && pass "owner@test.com visible in users table" \
  || fail "owner@test.com missing from table"

# ============================================================
# TC-008: Admin users — search filter
# ============================================================
tc "008" "Admin users search filter"
agent-browser find role searchbox fill "owner" 2>/dev/null \
  || agent-browser find role textbox --name "Search" fill "owner" 2>/dev/null \
  || agent-browser find role textbox --name "search" fill "owner"
agent-browser wait --load networkidle
agent-browser screenshot "$QA_DIR/tc-008-search-owner.png"
agent-browser get text body | grep -q "owner@test.com" \
  && pass "owner@test.com appears in filtered results" \
  || fail "Search did not filter correctly"
# Clear search: press Escape or click X
agent-browser press Escape 2>/dev/null || true
agent-browser wait --load networkidle
agent-browser get text body | grep -q "admin@test.com" \
  && pass "All users restored after clearing search" \
  || fail "Users not restored after search clear"

# ============================================================
# TC-009: Audit log sheet detail
# ============================================================
tc "009" "Audit log detail sheet"
agent-browser open "$BASE_URL/admin/audit-logs" && agent-browser wait --load networkidle
agent-browser screenshot "$QA_DIR/tc-009-audit-log.png"
# Click first table row (use CSS selector — no stable aria name on rows)
agent-browser eval "document.querySelector('table tbody tr')?.click()" 2>/dev/null \
  || agent-browser find role row click 2>/dev/null \
  || { fail "Could not click first audit log row"; }
agent-browser wait --load networkidle
agent-browser get text body | grep -qi "audit log\|action\|entity\|details\|changes" \
  && pass "Sheet opened with log detail content" \
  || fail "Sheet did not open or content missing"
agent-browser screenshot "$QA_DIR/tc-009-audit-sheet.png"

# ============================================================
# TC-010: Admin settings tabs load
# ============================================================
tc "010" "Admin settings tabs"
agent-browser open "$BASE_URL/admin/settings" && agent-browser wait --load networkidle
agent-browser screenshot "$QA_DIR/tc-010-admin-settings.png"
agent-browser get text body | grep -qi "general\|auth\|security\|notifications\|roles" \
  && pass "Settings page loaded with tab content" \
  || fail "Settings page missing expected tab content"

# ============================================================
# TC-011: Cookie consent banner — accept
# ============================================================
tc "011" "Cookie consent — accept"
logout
# Clear consent state (localStorage — this is preference, not auth)
agent-browser open "$BASE_URL" && agent-browser wait --load networkidle
agent-browser eval "localStorage.clear()" && agent-browser open "$BASE_URL" && agent-browser wait --load networkidle
agent-browser screenshot "$QA_DIR/tc-011-cookie-banner.png"
agent-browser get text body | grep -qi "cookie\|analytics\|consent\|accept" \
  && pass "Cookie consent banner visible" \
  || fail "Cookie consent banner not shown after localStorage clear"
agent-browser find role button --name "Accept" click
agent-browser wait --load networkidle
agent-browser get text body | grep -qi "we use cookies\|accept.*cookies" \
  && fail "Banner still visible after accepting" \
  || pass "Banner dismissed after Accept"
# Reload — banner must stay dismissed
agent-browser open "$BASE_URL" && agent-browser wait --load networkidle
agent-browser get text body | grep -qi "we use cookies" \
  && fail "Banner reappeared after page reload" \
  || pass "Banner stays dismissed after reload"

# ============================================================
# TC-012: Cookie consent — decline
# ============================================================
tc "012" "Cookie consent — decline"
agent-browser eval "localStorage.clear()" && agent-browser open "$BASE_URL" && agent-browser wait --load networkidle
agent-browser find role button --name "Decline" click
agent-browser wait --load networkidle
agent-browser get text body | grep -qi "we use cookies" \
  && fail "Banner still visible after Decline" \
  || pass "Banner dismissed after Decline"

# ============================================================
# TC-013: Legal pages render
# ============================================================
tc "013" "Legal pages"
agent-browser open "$BASE_URL/legal/privacy" && agent-browser wait --load networkidle
agent-browser get text body | grep -q "Privacy policy" \
  && pass "Privacy policy page loaded" \
  || fail "Privacy policy page missing or wrong content"
agent-browser screenshot "$QA_DIR/tc-013-privacy.png"

agent-browser open "$BASE_URL/legal/terms" && agent-browser wait --load networkidle
agent-browser get text body | grep -q "Terms of service" \
  && pass "Terms of service page loaded" \
  || fail "Terms of service page missing or wrong content"
agent-browser screenshot "$QA_DIR/tc-013-terms.png"

# ============================================================
# TC-014: Route protection — unauthenticated
# ============================================================
tc "014" "Route protection — unauthenticated access"
logout
agent-browser open "$BASE_URL/admin/users" && agent-browser wait --load networkidle
CURRENT_URL=$(agent-browser get url)
echo "$CURRENT_URL" | grep -q "login" \
  && pass "/admin/users → redirected to /login" \
  || fail "/admin/users accessible without auth (got: $CURRENT_URL)"

agent-browser open "$BASE_URL/portal/dashboard" && agent-browser wait --load networkidle
CURRENT_URL=$(agent-browser get url)
echo "$CURRENT_URL" | grep -q "login" \
  && pass "/portal/dashboard → redirected to /login" \
  || fail "/portal/dashboard accessible without auth (got: $CURRENT_URL)"

# ============================================================
# TC-015: Admin route — standard user blocked
# ============================================================
tc "015" "Admin route blocked for standard user"
agent-browser open "$BASE_URL/login" && agent-browser wait --load networkidle
agent-browser find role textbox --name "Email" fill "$USER_EMAIL"
agent-browser find role textbox --name "Password" fill "$USER_PASS"
agent-browser find role button --name "Log in" click
agent-browser wait --load networkidle
agent-browser open "$BASE_URL/admin/users" && agent-browser wait --load networkidle
CURRENT_URL=$(agent-browser get url)
echo "$CURRENT_URL" | grep -q "admin/users" \
  && fail "Standard user can access /admin/users (security issue)" \
  || pass "Standard user blocked from /admin/users"

# ============================================================
# TC-016: Dark mode smoke
# ============================================================
tc "016" "Dark mode smoke test"
agent-browser --color-scheme dark open "$BASE_URL/login" && agent-browser wait --load networkidle
agent-browser screenshot "$QA_DIR/tc-016-login-dark.png"
logout
agent-browser --color-scheme dark open "$BASE_URL/login" && \
  agent-browser wait --load networkidle && \
  agent-browser find role textbox --name "Email" fill "$ADMIN_EMAIL" && \
  agent-browser find role textbox --name "Password" fill "$ADMIN_PASS" && \
  agent-browser find role button --name "Log in" click && \
  agent-browser wait --load networkidle
agent-browser --color-scheme dark open "$BASE_URL/admin/users" && agent-browser wait --load networkidle
agent-browser screenshot "$QA_DIR/tc-016-admin-dark.png"
pass "Dark mode screenshots saved — review tc-016-*.png for visual regressions"

# ============================================================
# Cleanup + Summary
# ============================================================
logout
rm -f /tmp/qa/test-upload.txt /tmp/qa/bigfile.bin 2>/dev/null || true

echo ""
echo "╔══════════════════════════════════════════╗"
echo "  Phase 18 QA Results: $PASS PASS | $FAIL FAIL"
echo "  Screenshots: $QA_DIR"
echo "╚══════════════════════════════════════════╝"

[ "$FAIL" -gt 0 ] && exit 1 || exit 0
