---
TITLE: Account Security
AI_CONTEXT: Load when working on the Security tab — password change or email change with confirmation flow.
DEPENDENCIES:
  - ../README.md
TECH:
  - nextjs
  - supabase
STATUS: implemented
---

# Account Security

The Security tab contains two Cards:

1. **Password** — change the account password.
2. **Email address** — initiate an email change with a confirmation flow.

## PasswordForm

**Component:** `apps/web/components/account/password-form.tsx`

Uses `react-hook-form` + `zodResolver` with `updatePasswordSchema` from `apps/web/lib/auth/password-schemas.ts`. Mode is `onChange` so the submit button disables while the form is invalid.

- Calls `supabase.auth.updateUser({ password })` directly from the client.
- On success: fires `logAuthEvent("password_changed")` (fire-and-forget), toasts success, and resets the form.
- Errors map through `handleAuthError()` and surface via a `<Alert variant="destructive">` below the form.
- Submit button is right-aligned via `flex justify-end`.

## EmailChangeForm

**Component:** `apps/web/components/account/email-change-form.tsx`

Manages a two-stage flow via local state (`confirmedEmail`).

### Stage 1 (input form)

- Shows the current email as read-only display text.
- Validates the new email with `emailSchema` (Zod).
- Guards: new email must differ from the current email (case-insensitive comparison).
- Calls `supabase.auth.updateUser({ email: newEmail })`.
- On success: fires `logAuthEvent("email_change_requested")`, sets `confirmedEmail` state, clears the input.

### Stage 2 (confirmation banner)

- Renders an `<Alert>` with a `Mail` icon telling the user to check their inbox at `confirmedEmail`.
- Clarifies the current address remains active until the new one is confirmed.
- Provides a "Change a different address" link to reset back to the form.

## What is NOT implemented (fork decisions)

- **2FA (TOTP):** no two-factor authentication enrollment or management.
- **Sessions list / sign out other devices:** the boilerplate previously shipped a `Session management` Card with a "Sign out all other devices" button (`signOut({ scope: "others" })`); it was removed on 2026-05-08 as a fork-decision feature. The Supabase API call remains available; forks can re-add the UI if multi-device session control is part of the product.
- **Self-service account deactivation:** removed from the Security tab on the same date. See `../../account-deactivation.md` (admin-driven deactivation remains).
