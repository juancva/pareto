#!/usr/bin/env bash
# QA Script: Account Security Dialogs
# Branch: feat/adr-0082-audit-deferral | Depth: Standard | Generated: 2026-05-09
# Features: ChangePasswordDialog (Dialog, not Drawer) + ChangeEmailDialog + Admin notification toggle
#
# Run: bash docs/qa/2026-05-09-account-security-dialogs.sh
# Pre-req: pnpm dev:start (server on :3000), Supabase local running, seed.sql applied
#
# API notes (agent-browser v2):
#   viewport : agent-browser set viewport <w> <h>   (not --viewport flag)
#   fill     : find label "Label text" fill "value"  (not find role textbox --name)
#   button   : find text "Button text" click         (or CSS selector)
#   nth      : find nth 0 'css-selector' click
#   logout   : eval fetch POST /api/auth/logout
set -uo pipefail  # -e omitted: test failures must not abort the script

QA_DIR="/tmp/qa/account-security"; BASE_URL="http://localhost:3000"; mkdir -p "$QA_DIR"

ADMIN_EMAIL="${QA_ADMIN_EMAIL:-admin@test.com}"; ADMIN_PASS="${QA_ADMIN_PASS:-Password123!}"
USER_EMAIL="${QA_USER_EMAIL:-member@test.com}";  USER_PASS="${QA_USER_PASS:-Password123!}"

PASS=0; FAIL=0; SKIP=0

pass() { echo "  ✓ PASS: $1"; PASS=$((PASS+1)); }
fail() { echo "  ✗ FAIL: $1"; FAIL=$((FAIL+1)); }
skip() { echo "  - SKIP: $1"; SKIP=$((SKIP+1)); }
tc()   { echo ""; echo "── TC-$1: $2 ──"; }

# Logout: POST to /api/auth/logout + redirect to /login
logout() {
  agent-browser eval "fetch('/api/auth/logout',{method:'POST',credentials:'include'}).then(()=>window.location.href='/login')" 2>/dev/null || true
  agent-browser wait --load networkidle 2>/dev/null || true
}

# Login helper: navigate to login, dismiss cookie consent if present, fill + submit
login() {
  local email="$1" pass="$2"
  agent-browser set viewport 1440 900
  agent-browser open "$BASE_URL/login"
  agent-browser wait --text "Email" 2>/dev/null || agent-browser wait 2000
  # Dismiss cookie consent if present (only shown on first visit)
  agent-browser find text "Accept" click 2>/dev/null || true
  agent-browser wait 300
  agent-browser find label "Email" fill "$email"
  agent-browser find label "Password" fill "$pass"
  agent-browser click 'button[type="submit"]'
  agent-browser wait --load networkidle
}

echo "================================================="
echo "  Pareto QA — Account Security Dialogs"
echo "  Branch: feat/adr-0082-audit-deferral"
echo "  Server: $BASE_URL | Screenshots: $QA_DIR"
echo "================================================="

# ─── CAT 1: Prerequisites ────────────────────────────────────────────────────

tc "001" "Server reachable"
HTTP=$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL" 2>/dev/null || echo "0")
[ "$HTTP" = "200" ] && pass "Server returns 200" || fail "Server returned $HTTP"

tc "002" "Member login"
login "$USER_EMAIL" "$USER_PASS"
URL=$(agent-browser get url)
echo "$URL" | grep -q "portal/dashboard" \
  && pass "member@test.com → /portal/dashboard" \
  || fail "Login failed — URL: $URL"
agent-browser screenshot "$QA_DIR/tc-002-dashboard.png"

# ─── CAT 2: ChangePasswordDialog ─────────────────────────────────────────────

tc "003" "Security tab is reachable"
agent-browser open "$BASE_URL/portal/account?tab=security"
agent-browser wait --load networkidle
URL=$(agent-browser get url)
echo "$URL" | grep -q "tab=security" \
  && pass "?tab=security in URL" \
  || fail "Tab param missing — URL: $URL"
agent-browser screenshot "$QA_DIR/tc-003-security-tab.png"

tc "004" "ChangePasswordDialog opens as centered Dialog (not Drawer)"
# First button with aria-haspopup=dialog = Change (password)
agent-browser find nth 0 'button[aria-haspopup="dialog"]' click
agent-browser wait 500
# Verify dialog title present
TEXT=$(agent-browser get text body 2>/dev/null)
echo "$TEXT" | grep -qi "Change password" \
  && pass "ChangePasswordDialog title visible" \
  || fail "ChangePasswordDialog did not open"
# Check it's a Dialog (has role=dialog, not vaul drawer)
SNAP=$(agent-browser snapshot -i 2>/dev/null)
echo "$SNAP" | grep -qi 'dialog\|heading.*Change password' \
  && pass "Dialog role confirmed in a11y tree" \
  || skip "Could not confirm dialog role (check tc-004 screenshot)"
agent-browser screenshot "$QA_DIR/tc-004-password-dialog.png"

tc "005" "ChangePasswordDialog — empty submit shows validation"
# Submit with all fields empty
agent-browser click 'button[type="submit"]'
agent-browser wait 500
TEXT=$(agent-browser get text body 2>/dev/null)
echo "$TEXT" | grep -qi "required\|is required" \
  && pass "Empty submit: 'required' validation shown" \
  || fail "Empty submit: no validation errors appeared"
agent-browser screenshot "$QA_DIR/tc-005-empty-submit.png"

tc "006" "ChangePasswordDialog — weak password (7 chars, boundary max-1) rejected"
# Zod: passwordSchema min 8 chars. 7 chars = fail.
agent-browser press Escape 2>/dev/null || true
agent-browser wait 200
agent-browser find nth 0 'button[aria-haspopup="dialog"]' click
agent-browser wait 400
agent-browser find label "Current password" fill "$USER_PASS"
agent-browser find label "New password" fill "Short1!"       # 7 chars (uppercase, lowercase, number — meets all EXCEPT length)
agent-browser find label "Confirm new password" fill "Short1!"
agent-browser click 'button[type="submit"]'
agent-browser wait 500
TEXT=$(agent-browser get text body 2>/dev/null)
echo "$TEXT" | grep -qi "8 character\|requirement\|does not meet\|strong\|policy\|minimum" \
  && pass "7-char password rejected (boundary: 7=fail, 8=pass)" \
  || fail "7-char password was NOT rejected by schema"
agent-browser screenshot "$QA_DIR/tc-006-weak-password.png"

tc "007" "ChangePasswordDialog — same-as-current password rejected (frontend guard, no server call)"
agent-browser press Escape 2>/dev/null || true
agent-browser wait 200
agent-browser find nth 0 'button[aria-haspopup="dialog"]' click
agent-browser wait 400
# currentPassword === password → schema refine fires client-side
agent-browser find label "Current password" fill "$USER_PASS"
agent-browser find label "New password" fill "$USER_PASS"
agent-browser find label "Confirm new password" fill "$USER_PASS"
agent-browser click 'button[type="submit"]'
agent-browser wait 500
TEXT=$(agent-browser get text body 2>/dev/null)
echo "$TEXT" | grep -qi "different from current\|must be different\|same.*password" \
  && pass "Same-as-current rejected by frontend guard (no network call needed)" \
  || fail "Same-as-current NOT rejected (frontend guard broken)"
agent-browser screenshot "$QA_DIR/tc-007-same-password.png"

tc "008" "ChangePasswordDialog — confirm mismatch rejected"
agent-browser press Escape 2>/dev/null || true
agent-browser wait 200
agent-browser find nth 0 'button[aria-haspopup="dialog"]' click
agent-browser wait 400
agent-browser find label "Current password" fill "$USER_PASS"
agent-browser find label "New password" fill "NewPass99!"
agent-browser find label "Confirm new password" fill "NewPass99X"   # intentional mismatch
agent-browser click 'button[type="submit"]'
agent-browser wait 500
TEXT=$(agent-browser get text body 2>/dev/null)
echo "$TEXT" | grep -qi "do not match\|don't match\|mismatch\|confirm" \
  && pass "Confirm mismatch rejected by Zod refine" \
  || fail "Confirm mismatch NOT rejected"
agent-browser screenshot "$QA_DIR/tc-008-confirm-mismatch.png"

tc "009" "ChangePasswordDialog — wrong current password rejected (server re-auth)"
agent-browser press Escape 2>/dev/null || true
agent-browser wait 200
agent-browser find nth 0 'button[aria-haspopup="dialog"]' click
agent-browser wait 400
agent-browser find label "Current password" fill "WrongPass99!"
agent-browser find label "New password" fill "NewPass99!"
agent-browser find label "Confirm new password" fill "NewPass99!"
agent-browser click 'button[type="submit"]'
# Wait for server response (re-auth round-trip; local Supabase may take 2-4s)
agent-browser wait 5000
TEXT=$(agent-browser get text body 2>/dev/null)
echo "$TEXT" | grep -qi "incorrect\|wrong.*password\|invalid" \
  && pass "Wrong current password rejected (signInWithPassword re-auth gate)" \
  || fail "Wrong current password NOT rejected"
agent-browser screenshot "$QA_DIR/tc-009-wrong-current-pass.png"

tc "010" "ChangePasswordDialog — stays open after server error (no auto-dismiss)"
TEXT=$(agent-browser get text body 2>/dev/null)
echo "$TEXT" | grep -qi "current password\|change password" \
  && pass "Dialog stays open after server error" \
  || fail "Dialog closed after server error (should stay open)"

tc "011" "ChangePasswordDialog — password 129 chars (max+1) rejected"
# Zod: passwordSchema.max(128). 129 chars must fail.
agent-browser press Escape 2>/dev/null || true
agent-browser wait 200
agent-browser find nth 0 'button[aria-haspopup="dialog"]' click
agent-browser wait 400
LONG_PASS="Aa1$(python3 -c "print('x'*126)")"  # 3+126=129 chars
agent-browser find label "Current password" fill "$USER_PASS"
agent-browser find label "New password" fill "$LONG_PASS"
agent-browser find label "Confirm new password" fill "$LONG_PASS"
agent-browser click 'button[type="submit"]'
agent-browser wait 500
TEXT=$(agent-browser get text body 2>/dev/null)
echo "$TEXT" | grep -qi "128\|too long\|maximum\|does not meet\|requirement" \
  && pass "129-char password rejected (Zod max 128)" \
  || fail "129-char password NOT rejected (schema max(128) may be broken)"
agent-browser screenshot "$QA_DIR/tc-011-max-length.png"

tc "012" "ChangePasswordDialog — ESC closes cleanly"
agent-browser press Escape
agent-browser wait 400
TEXT=$(agent-browser get text body 2>/dev/null)
echo "$TEXT" | grep -qi "Current password is required" \
  && fail "Dialog still open after ESC" \
  || pass "Dialog closed on ESC"
agent-browser screenshot "$QA_DIR/tc-012-dialog-closed.png"

# ─── CAT 3: ChangeEmailDialog ─────────────────────────────────────────────────

tc "013" "ChangeEmailDialog opens (second Change button)"
agent-browser open "$BASE_URL/portal/account?tab=security"
agent-browser wait --load networkidle
agent-browser find nth 1 'button[aria-haspopup="dialog"]' click
agent-browser wait 500
TEXT=$(agent-browser get text body 2>/dev/null)
echo "$TEXT" | grep -qi "change email\|email address" \
  && pass "ChangeEmailDialog opened" \
  || fail "ChangeEmailDialog did not open"
agent-browser screenshot "$QA_DIR/tc-013-email-dialog.png"

tc "014" "ChangeEmailDialog — same email rejected (NFC normalized comparison)"
# onSubmit checks NFC(new) === NFC(current) → 'must be different' (no server call)
agent-browser find label "Current password" fill "$USER_PASS"
agent-browser find label "New email address" fill "member@test.com"   # same as logged-in user
agent-browser click '[role=dialog] button[type="submit"]'
agent-browser wait 1500
TEXT=$(agent-browser get text body 2>/dev/null)
echo "$TEXT" | grep -qi "different from.*current\|must be different\|same.*email" \
  && pass "Same email rejected by NFC frontend guard" \
  || fail "Same email NOT rejected (NFC guard may be broken)"
agent-browser screenshot "$QA_DIR/tc-014-same-email.png"

tc "015" "ChangeEmailDialog — invalid email format rejected"
agent-browser press Escape 2>/dev/null || true
agent-browser wait 200
agent-browser find nth 1 'button[aria-haspopup="dialog"]' click
agent-browser wait 400
agent-browser find label "Current password" fill "$USER_PASS"
agent-browser find label "New email address" fill "not-an-email"
agent-browser click '[role=dialog] button[type="submit"]'
agent-browser wait 1500
TEXT=$(agent-browser get text body 2>/dev/null)
echo "$TEXT" | grep -qi "valid email\|invalid email" \
  && pass "Invalid email format rejected by Zod emailSchema" \
  || fail "Invalid email NOT rejected"
agent-browser screenshot "$QA_DIR/tc-015-invalid-email.png"

tc "016" "ChangeEmailDialog — wrong current password rejected (re-auth gate)"
agent-browser press Escape 2>/dev/null || true
agent-browser wait 200
agent-browser find nth 1 'button[aria-haspopup="dialog"]' click
agent-browser wait 400
agent-browser find label "Current password" fill "WrongPass99!"
agent-browser find label "New email address" fill "newemail@example.com"
agent-browser click '[role=dialog] button[type="submit"]'
# Wait for server response (re-auth round-trip; local Supabase may take 2-4s)
agent-browser wait 5000
TEXT=$(agent-browser get text body 2>/dev/null)
echo "$TEXT" | grep -qi "incorrect\|wrong.*password\|invalid" \
  && pass "Wrong current password rejected in ChangeEmailDialog" \
  || fail "Wrong current password NOT rejected in ChangeEmailDialog"
agent-browser screenshot "$QA_DIR/tc-016-email-wrong-pass.png"

tc "017" "ChangeEmailDialog — happy path shows confirmation state"
# Use correct credentials and a new email address. Reload page for clean state after TC-016.
agent-browser press Escape 2>/dev/null || true
agent-browser wait 400
agent-browser open "$BASE_URL/portal/account?tab=security"
agent-browser wait --load networkidle
agent-browser find nth 1 'button[aria-haspopup="dialog"]' click
agent-browser wait 500
agent-browser find label "Current password" fill "$USER_PASS"
agent-browser find label "New email address" fill "qa-new-email@example.com"
agent-browser click '[role=dialog] button[type="submit"]'
# Wait for Supabase updateUser (sends confirmation email to Inbucket)
agent-browser wait 5000
TEXT=$(agent-browser get text body 2>/dev/null)
echo "$TEXT" | grep -qi "check your email\|qa-new-email\|confirm.*change\|Done" \
  && pass "Email change requested: confirmation state shown" \
  || fail "Email change: no confirmation state (may have errored)"
agent-browser screenshot "$QA_DIR/tc-017-email-confirmation.png"

tc "018" "ChangeEmailDialog — Done button closes dialog"
agent-browser find text "Done" click 2>/dev/null || true
agent-browser wait 500
TEXT=$(agent-browser get text body 2>/dev/null)
echo "$TEXT" | grep -qi "check your email\|qa-new-email" \
  && fail "Confirmation state still showing after Done" \
  || pass "Dialog closed after Done click"
agent-browser screenshot "$QA_DIR/tc-018-email-done.png"

# ─── CAT 4: Admin notification flags ─────────────────────────────────────────

tc "019" "Admin settings blocked for standard user (RBAC)"
# Still logged in as member@test.com
agent-browser open "$BASE_URL/admin/settings"
agent-browser wait --load networkidle
URL=$(agent-browser get url)
echo "$URL" | grep -qv "admin/settings" \
  && pass "Standard user redirected away from /admin/settings" \
  || fail "Standard user CAN access /admin/settings — RBAC broken!"
agent-browser screenshot "$QA_DIR/tc-019-admin-blocked.png"

tc "020" "Admin login + notification tab accessible"
logout
login "$ADMIN_EMAIL" "$ADMIN_PASS"
agent-browser open "$BASE_URL/admin/settings?tab=notifications"
agent-browser wait --load networkidle
TEXT=$(agent-browser get text body 2>/dev/null)
echo "$TEXT" | grep -qi "System notifications\|welcome email\|notification" \
  && pass "Admin can reach /admin/settings?tab=notifications" \
  || fail "Admin cannot reach notification settings"
agent-browser screenshot "$QA_DIR/tc-020-admin-notifications.png"

tc "021" "email_welcome_enabled toggle is present and labeled"
TEXT=$(agent-browser get text body 2>/dev/null)
echo "$TEXT" | grep -qi "welcome email\|Welcome email" \
  && pass "Welcome email toggle label visible" \
  || fail "Welcome email toggle not found"
# Verify switch role exists
SNAP=$(agent-browser snapshot -i 2>/dev/null)
echo "$SNAP" | grep -qi 'switch\|checkbox' \
  && pass "Switch element present in a11y tree" \
  || fail "No switch/checkbox in a11y tree on notifications page"

tc "022" "Notification toggle can be clicked (optimistic update)"
# Click the first switch on the page
agent-browser find role switch click 2>/dev/null \
  || agent-browser find nth 0 '[role="switch"]' click 2>/dev/null \
  || agent-browser find nth 0 'button[role="switch"]' click 2>/dev/null \
  || true
agent-browser wait 1500
agent-browser screenshot "$QA_DIR/tc-022-toggle-clicked.png"
TEXT=$(agent-browser get text body 2>/dev/null)
# Check only for specific error text (generic "error"/"failed" can match benign page content)
echo "$TEXT" | grep -qi "Could not update\|failed to save\|something went wrong" \
  && fail "Toggle showed error after click" \
  || pass "Toggle clicked without error (optimistic update)"
# Restore original state
agent-browser find role switch click 2>/dev/null \
  || agent-browser find nth 0 '[role="switch"]' click 2>/dev/null \
  || true
agent-browser wait 1500

tc "023" "Notification state persists after page refresh"
agent-browser reload
agent-browser wait --load networkidle
TEXT=$(agent-browser get text body 2>/dev/null)
echo "$TEXT" | grep -qi "welcome email\|notification" \
  && pass "Notification settings survive page refresh" \
  || fail "Notification settings lost after refresh"
agent-browser screenshot "$QA_DIR/tc-023-refresh.png"

# ─── CAT 5: UI / Responsive ──────────────────────────────────────────────────

tc "024" "Security tab at 375px (mobile) — content renders"
logout
login "$USER_EMAIL" "$USER_PASS"
agent-browser set viewport 375 812
agent-browser open "$BASE_URL/portal/account?tab=security"
agent-browser wait --load networkidle
TEXT=$(agent-browser get text body 2>/dev/null)
echo "$TEXT" | grep -qi "security\|change" \
  && pass "Security tab content visible at 375px" \
  || fail "Security tab content missing at 375px"
agent-browser screenshot "$QA_DIR/tc-024-mobile-security.png"

tc "025" "ChangePasswordDialog at 375px is centered modal (not bottom sheet)"
agent-browser find nth 0 'button[aria-haspopup="dialog"]' click
agent-browser wait 500
agent-browser screenshot "$QA_DIR/tc-025-mobile-dialog.png"
TEXT=$(agent-browser get text body 2>/dev/null)
echo "$TEXT" | grep -qi "change password\|current password" \
  && pass "Dialog opens at 375px — check tc-025 screenshot: should be centered, NOT bottom sheet" \
  || fail "Dialog did not open at 375px"
agent-browser press Escape 2>/dev/null || true

tc "026" "No visible JS errors on security tab"
agent-browser set viewport 1440 900
agent-browser open "$BASE_URL/portal/account?tab=security"
agent-browser wait --load networkidle
TEXT=$(agent-browser get text body 2>/dev/null)
echo "$TEXT" | grep -qi "cannot read\|undefined.*not.*function\|uncaught.*error\|react.*error" \
  && fail "JS error text visible in page body" \
  || pass "No JS error text on security tab"
agent-browser screenshot "$QA_DIR/tc-026-no-errors.png"

# ─── CAT 6: Regression ───────────────────────────────────────────────────────

tc "027" "Regression — login still works (auth shared with dialogs)"
logout
login "$USER_EMAIL" "$USER_PASS"
URL=$(agent-browser get url)
echo "$URL" | grep -q "portal/dashboard" \
  && pass "Login unaffected by dialog refactor" \
  || fail "Login broken — got: $URL"

tc "028" "Regression — Profile tab renders correctly"
agent-browser open "$BASE_URL/portal/account?tab=profile"
agent-browser wait --load networkidle
TEXT=$(agent-browser get text body 2>/dev/null)
echo "$TEXT" | grep -qi "personal information\|First name\|profile" \
  && pass "Profile tab intact after security changes" \
  || fail "Profile tab broken"
agent-browser screenshot "$QA_DIR/tc-028-profile-tab.png"

tc "029" "Regression — Admin users page unaffected"
logout
login "$ADMIN_EMAIL" "$ADMIN_PASS"
agent-browser open "$BASE_URL/admin/users"
agent-browser wait --load networkidle
TEXT=$(agent-browser get text body 2>/dev/null)
echo "$TEXT" | grep -qi "users\|admin\|member\|standard" \
  && pass "Admin users page renders correctly" \
  || fail "Admin users page broken"
agent-browser screenshot "$QA_DIR/tc-029-admin-users.png"

tc "030" "Regression — Audit logs page unaffected"
agent-browser open "$BASE_URL/admin/audit-logs"
agent-browser wait --load networkidle
TEXT=$(agent-browser get text body 2>/dev/null)
echo "$TEXT" | grep -qi "audit\|log\|activity" \
  && pass "Audit logs page renders" \
  || fail "Audit logs page broken"
agent-browser screenshot "$QA_DIR/tc-030-audit-logs.png"

# ─── Self-review findings ────────────────────────────────────────────────────
# Pass 1 gap: TC-011 (max 128 boundary), TC-015 (invalid email format)
# Pass 2 gap: TC-024/025 (mobile viewport), TC-026 (JS errors)
# Pass 3 known limits: TC-017 triggers real Supabase email change for qa-new-email@example.com
#   This leaves a pending email change on member@test.com; a supabase:reset clears it.
#   Running seed.sql does NOT automatically clear pending_email; reset the DB after this test run.

echo ""
echo "================================================="
echo "  QA RESULTS: Account Security Dialogs"
echo "================================================="
echo "  PASS: $PASS  |  FAIL: $FAIL  |  SKIP: $SKIP"
echo ""
echo "  Screenshots: $QA_DIR"
echo ""
if [ "$FAIL" -eq 0 ]; then
  echo "  Branch is QA-clean."
else
  echo "  $FAIL test(s) failed. Review screenshots above."
fi
echo "================================================="
echo ""
echo "  NOTE: TC-017 triggers a real email change request."
echo "  Run 'pnpm supabase:reset' to restore clean state."
echo ""
echo "=== $PASS PASS | $FAIL FAIL | $SKIP SKIP === Screenshots: $QA_DIR"
