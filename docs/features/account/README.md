---
TITLE: Account and Profile
AI_CONTEXT: Load when building user settings, profile page, or account management. Documents tab structure, section layout, and what is/is not implemented.
DEPENDENCIES:
  - ../../context/domain-rules/auth-flow.md
  - profile/README.md
  - security/README.md
TECH:
  - nextjs
  - supabase
STATUS: implemented
---

# Account and Profile

The account page lives at `/portal/account` and renders `AccountTabs` — a client component that manages tab state via URL params (`?tab=profile|security`) using nuqs with `history: "replace"`. Unknown values fall back to `profile`.

## Tab structure

| Tab      | Status      | Components                              | Content                                   |
| -------- | ----------- | --------------------------------------- | ----------------------------------------- |
| Profile  | Implemented | `ProfileForm`                           | Personal information (avatar, name)       |
| Security | Implemented | `PasswordForm`, `EmailChangeForm`       | Password change + email change with OTP   |

## Layout pattern

Each tab content uses `flex flex-col gap-6` to separate Cards. Each section is a `<Card>` with `<CardHeader>` + `<CardContent>` so the headers carry the section title and description and the content area renders the form.

## Server component

`apps/web/app/(app)/portal/account/page.tsx` fetches the authenticated user via `getClaims()` and the profile via an RPC before rendering `AccountTabs` with `initialFirstName`, `initialLastName`, `avatarUrl`, `email`, and `userId` props.

## What is NOT implemented (fork decisions)

- **Notifications preferences:** the boilerplate has no `user_notification_preferences` table, no preferences RPC, no UI. The earlier `Notifications` placeholder tab was removed on 2026-05-08 because disabled toggles with hardcoded defaults misled forkers about what shipped. Forks that need notification preferences should add the table, RPC, hook, and Switch UI as a feature.
- **Self-service account deactivation:** no `Danger zone` UI. Admin-driven deactivation remains via `deactivate_user(uuid)` from the admin users panel (see `account-deactivation.md`).
- **Sessions list / sign out other devices:** no UI. `supabase.auth.signOut({ scope: "others" })` is available if a fork chooses to add it.
- **2FA (TOTP):** no two-factor authentication enrollment or management.

## Sub-docs

- [profile/README.md](profile/README.md) — avatar upload and name fields
- [profile/fields.md](profile/fields.md) — `profiles` table fields
- [security/README.md](security/README.md) — password change and email change with confirmation flow

## Related Standards

- See `agent-os/standards/frontend/form-patterns.md`
- See `agent-os/standards/frontend/spacing-scale.md`
