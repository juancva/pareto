---
TITLE: Account Security
AI_CONTEXT: Load when working on the Security tab (password change, email change with confirmation flow).
DEPENDENCIES:
  - ../README.md
TECH:
  - nextjs
  - supabase
STATUS: implemented
---

# Account Security

The Security tab renders two centered shadcn `Dialog` modals (not `ResponsiveDialog`):

1. **Password** : `ChangePasswordDialog`. Re-auth + `updateUser({ password })` + signOut others (OWASP).
2. **Email address** : `ChangeEmailDialog`. Re-auth + `updateUser({ email })` + Supabase email confirmation flow.

## ChangePasswordDialog

**Component:** `components/account/change-password-dialog.tsx`

- Re-authenticates via `signInWithPassword` before `updateUser({ password })`.
- Revokes other sessions on success via `signOut({ scope: "others" })` (OWASP best practice).
- Fields: `currentPassword` (autoFocus) + `PasswordFieldGroup` + `confirmPassword`.
- Logs `password_reauth_failed` and `password_changed` events.
- Plain `Dialog` (centered modal). Account security forms are always accessed on desktop-like surfaces, so no Drawer fallback.

## ChangeEmailDialog

**Component:** `components/account/change-email-dialog.tsx`

- Re-authenticates via `signInWithPassword` before `updateUser({ email })`.
- Shows pending confirmation banner inside the dialog on success.
- Fields: `currentPassword` (autoFocus) + email.
- Logs `email_reauth_failed` and `email_change_requested` events.

## Removed: Session management

`SessionsList` was removed on 2026-05-08 (ADR-0083). Session revocation is now implicit: `ChangePasswordDialog` calls `signOut({ scope: "others" })` after a successful password change. Forks that need explicit session UI can reintroduce it.

## What is NOT implemented

- **2FA (TOTP):** No two-factor authentication enrollment or management.
- **Active sessions list:** Supabase Auth's full device/session list is not surfaced.
