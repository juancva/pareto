# Dogfood Report: Admin Edit User Dialog

| Field | Value |
|-------|-------|
| Date | 2026-05-10 |
| Branch | feat/admin-edit-user-dialog |
| Commits tested | 585fb42 + ae7a003 (+ 1f3f97d, 6b83f2f on top) |
| App URL | http://localhost:3000 |
| Scope | /admin/users edit dialog, realtime, audit logs |
| Tester | dogfood skill (Opus 4.7) |

## Summary

| Outcome | Count |
|---------|-------|
| Cases passed | 14 |
| Bugs found | 2 |
| Fixes applied | 2 |
| Pending manual review | 1 |

| Bug severity | Count |
|----------|-------|
| Critical | 1 |
| High | 1 |

## Cases passed

| # | Case | Result |
|---|------|--------|
| 1 | Row dropdown shows Edit user / Reset password / Deactivate (no "Change role") | PASS |
| 2 | Edit dialog opens with Avatar uploader (min-h 44px confirmed), First/Last name, Role, Email | PASS |
| 3 | Save name + role mutations: toast "Changes saved.", dialog closes, table refreshes (after fix) | PASS |
| 4 | Email change AlertDialog wording: "This takes effect immediately. The user is not notified." (no confirmation-email text) | PASS |
| 5 | Email change writes to auth.users; pending UI wired (isPending gates disable + Saving... label) | PASS |
| 6 | Save with no changes: toast "No changes to save.", dialog stays open | PASS |
| 7 | Validation: aria-invalid="true", aria-describedby -> error with role="alert" + aria-live="assertive" | PASS |
| 8 | Realtime /admin/users: tab 1 edit reflected in tab 2 without reload (verified after BUG-001 fix) | PASS |
| 10 | Reset password disabled for another admin; tooltip "Cannot reset another admin's password" | PASS |
| 11 | Audit logs include user.profile_updated, user.email_changed_by_admin, user.role_changed with correct beforeData/afterData | PASS |
| 12 | No console errors or warnings during all flows (only HMR/DevTools logs) | PASS |
| 13 | Server logs: no new errors from branch flows. Pre-existing: marketing logo warnings + 127.0.0.1 cross-origin block | PASS (out-of-scope findings documented) |
| 9 | Realtime /portal/account: top-right avatar updated to "RT" within seconds of admin edit, without reload. Form fields intentionally retain initial values (React Hook Form design) | PASS |
| 5b | TC-5 pending state: window.fetch patch doesn't intercept Next.js Server Actions (use React internal transport). Code path verified at edit-user-dialog.tsx:351-354, 386-389 | VERIFIED (code) |
| Lighthouse | /admin/users a11y score: 96/100 (1 weighted failure: color-contrast on AvatarFallback bg-muted/text-muted-foreground in components/ui/avatar.tsx — pre-existing, not introduced by branch) | PASS (pre-existing) |
| Dialog a11y | Structural axe check on open dialog: all inputs labeled, errors live="assertive", hidden file input + native select both aria-hidden="true". 0 dialog-specific violations | PASS |

## Bugs found

### BUG-001: List does not refresh after admin mutation (cache key mismatch)

| Field | Value |
|-------|-------|
| Severity | critical |
| Category | functional |
| Feature Area | admin/users |
| File | packages/hooks/src/query-keys/admin.ts:3-4 |
| TC Reference | TC-3, TC-8 |

Description

adminKeys.users() returned ["admin", "users", undefined] (length 3). The active useAdminUsers query keys with the filters object (length 3 too) so React Query's prefix match fails at index 2 (undefined vs {...filters}). Every mutation that called invalidateQueries({ queryKey: adminKeys.users() }) (profile update, email change, role change, deactivate, reactivate) appeared to succeed (toast, DB write), but the table only refreshed after a hard reload. Same defect breaks the realtime channel invalidation on the same hook (line 94). Audit-log invalidations had the identical shape (auditLogs()).

Why it matters: admins thought their edits silently failed. Realtime appeared broken even though the channel was firing. Audit-log refresh was equally affected.

Fix applied: commit 8786968. Strip the trailing undefined when no filters are provided so the invalidate key becomes a true prefix of the active query key. Same change for auditLogs. Typecheck clean. Regression verified live: editing last name QA -> QA2 updated the table without reload; cross-tab edit reflected in <2s.

---

### BUG-002: changeUserEmailAction rejects seed UUIDs (surfaces as "Invalid email address.")

| Field | Value |
|-------|-------|
| Severity | high (blocks email change in dev/QA, not prod) |
| Category | functional |
| Feature Area | admin/users -> change email |
| File | apps/web/lib/admin/server-actions.ts:224 |
| TC Reference | TC-4, TC-5 |

Description

changeEmailInputSchema used z.uuid() (zod v4). Zod v4 enforces the version nibble in position 13 ([1-8]). Seeded fixture ids like 00000000-0000-0000-0000-000000000011 fail the regex; the action returns error: "invalid_input", which the dialog maps to "Invalid email address." The wording is misleading (the email is valid; the user id was rejected). Real auth ids are gen_random_uuid() v4 and pass either validator, so production was not affected. But every developer/QA running the seed hits a hard wall on TC-4/TC-5.

Fix applied: commit ef9279f. Switched to z.guid() (lenient UUID-format check). Server-side ownership/admin guards (assertCanModifyUser) are unchanged, so security posture is identical. Retested: email change to owner-renamed@test.com succeeded, DB updated, toast "Changes saved.", audit row written with old + new email.

## Fixes applied

| Commit | Files | Lines |
|--------|-------|-------|
| 8786968 | packages/hooks/src/query-keys/admin.ts | +6/-2 |
| ef9279f | apps/web/lib/admin/server-actions.ts | +4/-1 |

## Pending manual review

1. TC-5 visual pending state. Next.js Server Actions use React's internal transport, not window.fetch, so monkey-patching fetch doesn't intercept the call. The code path is verified statically (edit-user-dialog.tsx:351-354, 386-389). If a visual screenshot is required, use Chrome DevTools Network panel -> Throttling preset "Slow 3G" before clicking "Yes, change email", then capture manually.

## Out of branch scope (surfaced for future cleanup)

These were found in the dev server logs and Lighthouse audit. None were introduced by this branch:

- Marketing logo warnings: shadcn-ui-wordmark.svg, vercel-wordmark.svg, supabase-wordmark.svg, tailwind-wordmark-light.svg each lack the complementary width/height "auto" style. Fix: add `style={{ height: "auto" }}` or `style={{ width: "auto" }}` to the non-fixed dimension.
- Cross-origin 127.0.0.1 block: Next 16 dev safety feature. Fix: add `allowedDevOrigins: ['127.0.0.1']` to next.config.ts.
- AvatarFallback color-contrast (Lighthouse score 96/100): bg-muted + text-muted-foreground pairing in components/ui/avatar.tsx:46 (shadcn pre-built). Not modified by this branch. Requires token adjustment in globals.css if contrast ratio must meet WCAG AA.

## Screenshots

All under docs/qa/2026-05-10-admin-edit-user-dogfood/screenshots/:

- 01-admin-users.png, tc01-owner-dropdown.png
- tc02-edit-dialog-initial.png
- tc03-save-changes.png
- tc04-email-alertdialog.png
- tc05-pending-state.png, tc05-before-retry.png
- tc06-no-changes-toast.png
- tc07-validation-error.png
- tc08-tab2-before.png, tc08-tab2-after.png
- tc09-owner-account-before.png, tc09-owner-account-after.png (avatar "RT" in top-right proves realtime fired)
- tc10-reset-pw-admin.png
- tc11-audit-logs.png, tc11-audit-detail.png
- lighthouse-dialog-open.png (dialog state during Lighthouse run)
- lighthouse/report.html (full Lighthouse HTML report, score 96/100)

## DB evidence captured

- Profile after TC-3 save: first_name="Edited Owner", last_name="QA", app_role="admin"
- auth.users after TC-5: email="owner-renamed@test.com"
- Owner restored to baseline at end of session (owner@test.com, "Standard Org Owner", "Test", standard).
