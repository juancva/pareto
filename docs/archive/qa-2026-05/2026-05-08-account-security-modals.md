# QA Test Plan: Account Security Modal Flows (Password + Email)

Branch: `feat/adr-0082-audit-deferral`
Date: 2026-05-08
Files under test:
- `packages/validators/src/password-schemas.ts`
- `apps/web/components/account/change-password-dialog.tsx`
- `apps/web/components/account/change-email-dialog.tsx`
- `apps/web/components/account/account-tabs.tsx`

## Environment

- Local Supabase, slot 0 (port 54321), Mailpit at 54324
- Dev server: http://localhost:3000 (Next.js 16.2.5 Turbopack)
- Seed user: `owner@test.com` / `Password123!`
- Browser: agent-browser (headless Chrome via Playwright)

## Test cases

### Password dialog (8)

| # | Case | Method | Expected |
|---|------|--------|----------|
| P1 | Open dialog: autoFocus on currentPassword | UI inspect | activeElement = input[name=currentPassword] |
| P2 | Touch all 3 fields, leave empty | UI focus+blur | 3 form-message errors: "Current password is required", "Password is required", "Please confirm your password" |
| P3 | Wrong current password + valid new | API contract | signInWithPassword 400 invalid_credentials; component sets form error "Current password is incorrect" |
| P4 | Correct current + weak new ("abc") | Schema unit test | passwordSchema fails with "Password does not meet all requirements" |
| P5 | New password = current password | Schema unit test | refine fails with "New password must be different from current password" |
| P6 | confirmPassword mismatch | Schema unit test | refine fails with "Passwords do not match" |
| P7 | Happy path: valid current + new + match | API + DB | updateUser 200; auth.users.encrypted_password hash changes |
| P8 | Re-login with new password | API | New password 200 OK; old password 400 invalid_credentials |

### Email dialog (6)

| # | Case | Method | Expected |
|---|------|--------|----------|
| E1 | Open dialog: autoFocus on currentPassword | UI inspect | activeElement = input[name=currentPassword] |
| E2 | New email = current (case-insensitive) | Component logic review | client guard: form.setError("email", "must be different from current address") |
| E3 | Wrong current + valid new email | API contract | signInWithPassword 400; component sets currentPassword error |
| E4 | Happy path: valid current + new email | API + DB + Mailpit | updateUser 200; auth.users.email_change set; confirmation email arrives |
| E5 | Done button closes alert state | UI inspect | dialog state resets; reopen shows form, not alert |
| E6 | Verify Mailpit confirmation arrived | Mailpit API | /api/v1/messages contains 1 message to qa-newemail@test.com |

### Cross-cutting (3)

| # | Case | Method | Expected |
|---|------|--------|----------|
| X1 | Close-during-submit guard | Component code review | handleOpenChange returns early when isSubmitting=true |
| X2 | Mobile drawer (375px viewport) | UI screenshot | ResponsiveDialog renders Drawer (bottom sheet), not centered Dialog |
| X3 | onAuthStateChange single-fire | Code review | signInWithPassword refreshes JWT silently; no SIGNED_OUT/SIGNED_IN cycle |

## Server-side verification gates

- DB: `SELECT encrypted_password` before/after happy path → must differ
- DB: `SELECT email_change, email_change_sent_at` after happy path → must be set
- DB: `SELECT * FROM auth.refresh_tokens` after signOut(scope:'others') → other tokens removed, current preserved
- Mailpit: `GET /api/v1/messages` after email change → 1 message
