#!/bin/bash
# QA Script: DataTable Demo — agent-browser headless E2E
# Feature: DataTable component with sorting, filtering, pagination, row selection, column visibility
# Route: /protected/data-table-demo (requires auth)
# Generated: 2026-03-26

set -e
BASE="http://localhost:3000"
SCREENSHOTS="/tmp/qa"
EMAIL="admin@test.com"
PASSWORD="Password123!"
SESSION="qa-datatable"

echo "=== TC-000: Auth Setup ==="
agent-browser --session-name "$SESSION" open "$BASE/auth/login"
agent-browser wait --load networkidle && agent-browser snapshot -i
agent-browser fill @e1 "$EMAIL"
agent-browser fill @e2 "$PASSWORD"
agent-browser click @e3
sleep 2
agent-browser wait --load networkidle
agent-browser screenshot "$SCREENSHOTS/tc-000-auth.png"
echo "Auth complete"

echo "=== TC-001: Navigate to DataTable Demo ==="
agent-browser open "$BASE/protected/data-table-demo"
agent-browser wait --load networkidle && agent-browser snapshot -i
agent-browser screenshot "$SCREENSHOTS/tc-001-page-load.png"
echo "VERIFY: Page title 'DataTable Demo', table with 10 rows visible (25 total, paginated)"

echo "=== TC-002: Verify Default State (With Data) ==="
agent-browser snapshot -i
agent-browser screenshot "$SCREENSHOTS/tc-002-default-state.png"
echo "VERIFY: Demo state dropdown shows 'With data', table has rows, pagination shows 'Page 1 of 3'"

echo "=== TC-003: Switch to Loading State ==="
agent-browser snapshot -i
# Click the demo state dropdown and select Loading
agent-browser click '[id="demo-state"]' 2>/dev/null || agent-browser find "Demo state" --click
sleep 1
agent-browser snapshot -i
agent-browser find "Loading" --click
sleep 1
agent-browser snapshot -i
agent-browser screenshot "$SCREENSHOTS/tc-003-loading-state.png"
echo "VERIFY: Skeleton rows visible instead of data table"

echo "=== TC-004: Switch to Empty State ==="
agent-browser snapshot -i
agent-browser click '[id="demo-state"]' 2>/dev/null || agent-browser find "Demo state" --click
sleep 1
agent-browser snapshot -i
agent-browser find "Empty" --click
sleep 1
agent-browser snapshot -i
agent-browser screenshot "$SCREENSHOTS/tc-004-empty-state.png"
echo "VERIFY: 'No results.' message centered in table body"

echo "=== TC-005: Switch Back to Data ==="
agent-browser snapshot -i
agent-browser click '[id="demo-state"]' 2>/dev/null || agent-browser find "Demo state" --click
sleep 1
agent-browser snapshot -i
agent-browser find "With data" --click
sleep 1
agent-browser wait --load networkidle && agent-browser snapshot -i
agent-browser screenshot "$SCREENSHOTS/tc-005-data-restored.png"
echo "VERIFY: Table shows data again with 10 rows"

echo "=== TC-006: Column Sorting (Name) ==="
agent-browser snapshot -i
agent-browser find "Name" --click
sleep 0.5
agent-browser snapshot -i
agent-browser screenshot "$SCREENSHOTS/tc-006-sort-name-asc.png"
echo "VERIFY: Name column sorted ascending (User 1, User 10, User 11...)"
agent-browser find "Name" --click
sleep 0.5
agent-browser screenshot "$SCREENSHOTS/tc-006-sort-name-desc.png"
echo "VERIFY: Name column sorted descending"

echo "=== TC-007: Global Filter ==="
agent-browser snapshot -i
agent-browser find "Search..." --click
agent-browser type "User 2"
sleep 1
agent-browser snapshot -i
agent-browser screenshot "$SCREENSHOTS/tc-007-filter.png"
echo "VERIFY: Only rows matching 'User 2' visible (User 2, User 20-25)"
# Clear filter
agent-browser find "Search..." --click
agent-browser key "ctrl+a"
agent-browser key "Backspace"
sleep 1

echo "=== TC-008: Pagination ==="
agent-browser snapshot -i
agent-browser find "Next" --click
sleep 0.5
agent-browser snapshot -i
agent-browser screenshot "$SCREENSHOTS/tc-008-page2.png"
echo "VERIFY: Page 2 of 3, different rows shown, Previous button enabled"
agent-browser find "Previous" --click
sleep 0.5
agent-browser screenshot "$SCREENSHOTS/tc-008-page1-back.png"
echo "VERIFY: Back to Page 1 of 3"

echo "=== TC-009: Rows Per Page ==="
agent-browser snapshot -i
agent-browser find "Rows per page" --click 2>/dev/null || true
sleep 0.5
agent-browser snapshot -i
agent-browser find "20" --click 2>/dev/null || true
sleep 0.5
agent-browser snapshot -i
agent-browser screenshot "$SCREENSHOTS/tc-009-rows-per-page.png"
echo "VERIFY: 20 rows visible, pagination shows Page 1 of 2"

echo "=== TC-010: Row Selection ==="
agent-browser snapshot -i
# Click first row checkbox
agent-browser find "Select row" --click 2>/dev/null || true
sleep 0.5
agent-browser snapshot -i
agent-browser screenshot "$SCREENSHOTS/tc-010-row-selected.png"
echo "VERIFY: '1 of N row(s) selected' text visible, row highlighted"

echo "=== TC-011: Column Visibility ==="
agent-browser snapshot -i
agent-browser find "Columns" --click
sleep 0.5
agent-browser snapshot -i
agent-browser screenshot "$SCREENSHOTS/tc-011-column-dropdown.png"
echo "VERIFY: Dropdown with toggleable columns"
# Toggle email column off
agent-browser find "email" --click 2>/dev/null || true
sleep 0.5
agent-browser snapshot -i
agent-browser screenshot "$SCREENSHOTS/tc-011-email-hidden.png"
echo "VERIFY: Email column hidden from table"

echo "=== TC-012: Responsive (Mobile 375px) ==="
agent-browser set viewport 375 812
sleep 0.5
agent-browser snapshot -i
agent-browser screenshot "$SCREENSHOTS/tc-012-mobile.png"
echo "VERIFY: Table has horizontal scroll, no layout breakage"

echo "=== TC-013: Responsive (Desktop 1440px) ==="
agent-browser set viewport 1440 900
sleep 0.5
agent-browser snapshot -i
agent-browser screenshot "$SCREENSHOTS/tc-013-desktop.png"
echo "VERIFY: Full table visible without horizontal scroll"

echo "=== TC-014: Unauthenticated Access ==="
agent-browser open "$BASE/protected/data-table-demo" --incognito 2>/dev/null || true
sleep 2
agent-browser screenshot "$SCREENSHOTS/tc-014-unauth.png"
echo "VERIFY: Redirected to /auth/login (route protection works)"

echo "=== CLEANUP ==="
agent-browser close
echo ""
echo "=== QA COMPLETE ==="
echo "Screenshots saved to $SCREENSHOTS/"
echo "Review screenshots to verify all assertions."
