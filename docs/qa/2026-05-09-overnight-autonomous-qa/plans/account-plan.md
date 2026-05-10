# Account Page QA Plan — 2026-05-09

## Route

`/account` (served by `apps/web/app/(app)/account/page.tsx` via `AccountSettingsView`).
`/portal/account` redirects → `/account`.

## Tabs

| Tab | Key |
|---|---|
| Profile | `?tab=profile` |
| Security | `?tab=security` |
| Appearance | `?tab=appearance` |

## Scripts

| Script | Flow | Priority |
|---|---|---|
| `account-change-profile.mjs` | Change first/last name, assert DB + audit_log | P0 |
| `account-change-email.mjs` | Initiate email change, confirm via Mailpit link, assert auth.users | P0 |
| `account-change-password.mjs` | Change password, assert old password rejected, new password works | P0 |
| `account-deactivate.mjs` | NOT scripted — see note below | N/A |

## Deactivate feature status

Migration `20260508130000_drop_deactivate_my_account.sql` DROPS `public.deactivate_my_account()`.
The `danger-zone.tsx` component and self-service deactivation UI are being removed from the template
as a fork-decision feature (product-specific support/retention workflow).
Admin-driven deactivation RPCs (`deactivate_user`, `reactivate_user`) remain intact.

**Result: no E2E script for deactivate. The feature is removed from this branch.**

## Test users

All scripts create `qa-<flow>-<ts>@example.com` via sign-up, clean up at start and end.
Seed users (`admin@test.com`, `owner@test.com`, `member@test.com`) are never mutated.

## Asserts per script

### account-change-profile

1. DOM: toast "Profile updated." visible after save.
2. DB `profiles`: `first_name` + `last_name` match submitted values.
3. DB `audit_logs`: entry with `action = 'user.profile_updated'` for the user.
4. Console: no page errors.

### account-change-email

1. DOM: pending-email alert visible with new address after submit.
2. Mailpit: email sent to new address containing a confirmation link.
3. Confirm link followed via agent-browser (opens `/auth/confirm` callback).
4. DB `auth.users`: `email` updated to new address.
5. Login with new email succeeds; old email login fails.
6. DB `audit_logs`: entry with `action = 'email_change_requested'`.
7. Console: no page errors.

### account-change-password

1. DOM: toast "Password updated. All other sessions have been signed out." visible.
2. Login with old password returns error.
3. Login with new password succeeds and redirects to `/portal/dashboard`.
4. DB `audit_logs`: entry with `action = 'password_changed'`.
5. Console: no page errors.

## Known risks

- Email change requires Supabase local SMTP (Mailpit on port 54324).
- Supabase default: sends confirmation only to NEW address (no dual-confirmation unless `SECURE_EMAIL_CHANGE_ENABLED=true`). Script handles single-email case; comment explains dual-email case.
- Password change uses re-auth (`signInWithPassword`) + `updateUser` + `signOut({ scope: 'others' })`. Old session invalidation is browser-tab-level; script verifies by logging in fresh with old password.
