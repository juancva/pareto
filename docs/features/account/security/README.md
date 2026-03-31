---
TITLE: Account Security
AI_CONTEXT: Load when working on the Security tab — password change, email change with confirmation flow, or session management.
DEPENDENCIES:
  - ../README.md
TECH:
  - nextjs
  - supabase
STATUS: implemented
---

# Account Security

The Security tab contains three sections separated by `<Separator />` components:

1. **Password** — change the account password.
2. **Email address** — initiate an email change with a confirmation flow.
3. **Session management** — view the current session and sign out all other devices.

## PasswordForm

**Component:** `components/account/password-form.tsx`

Uses `react-hook-form` + `zodResolver` with `updatePasswordSchema` from `lib/auth/password-schemas.ts`. Mode is `onChange` so the submit button disables while the form is invalid.

- Calls `supabase.auth.updateUser({ password })` directly from the client.
- On success: fires `logAuthEvent("password_changed")` (fire-and-forget), toasts success, and resets the form.
- Errors map through `handleAuthError()` and surface via a `<Alert variant="destructive">` below the form.
- Submit button is right-aligned via `flex justify-end`.

## EmailChangeForm

**Component:** `components/account/email-change-form.tsx`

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

## SessionsList

**Component:** `components/account/sessions-list.tsx`

Renders a `<Card>` with `CardHeader` + `CardContent`. The action button lives inside `CardContent` (consistent with the Danger Zone Card pattern).

- Displays the current session with an `Active` badge.
- "Sign out all other devices" button opens an `<AlertDialog>` for confirmation before acting.
- On confirm: calls `supabase.auth.signOut({ scope: "others" })`.
- On success: fires `logAuthEvent("sessions_revoked")` and toasts success.
- Errors surface inline via a `role="alert"` paragraph above the button.

## What is NOT implemented

- **2FA (TOTP):** No two-factor authentication enrollment or management.
- **Active sessions list:** The UI shows only the current session. A full list of devices/sessions from Supabase Auth is not fetched or displayed.
