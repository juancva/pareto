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

The account page lives at `/portal/account` and renders `AccountTabs` — a client component that manages tab state via URL params (`?tab=profile|security|notifications|files`) using nuqs with `history: "replace"`.

## Tab structure

| Tab           | Status      | Components                                          | Content                                                                                  |
| ------------- | ----------- | --------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Profile       | Implemented | `ProfileForm`                                       | Personal information section (avatar, first/last name)                                   |
| Security      | Implemented | `ChangePasswordDialog`, `ChangeEmailDialog`         | Password change (re-auth + signOut others) and email change (re-auth + email confirm)    |
| Appearance    | Implemented | `AppearanceSettings`, `ThemeSync`                   | Theme switcher (light/dark/system). Writes `profiles.theme_preference` via `useUpdateProfile` on every change. `ThemeSync` (mounted in `(app)` layout) hydrates next-themes from the DB value on load. |

## Layout pattern

Each tab uses `space-y-8` to separate sections. Sections are wrapped in `<section aria-labelledby>` with an `<h3>` heading. Between independent sections, a `<Separator />` creates visual separation.

## Server component

`app/(app)/portal/account/page.tsx` fetches the authenticated user via `getClaims()` and the profile via `get_my_profile` RPC before rendering `AccountTabs` with `initialFirstName`, `initialLastName`, `avatarUrl`, `email`, `userId`, and `initialThemePreference` props. Theme hydration for the broader app shell is handled by `ThemeSync` (mounted in `(app)/layout.tsx`), not by the account page directly.

## What is NOT implemented

- **2FA:** No TOTP or backup-codes flow implemented.
- **Account deactivation backend:** UI (`DangerZone`) removed and RPC `deactivate_my_account` dropped 2026-05-08 via migration `20260508130000_drop_deactivate_my_account.sql`. Reintroduce as a fork-time decision once GDPR/cascade rules are defined.
- **Notifications tab:** Removed (2026-05-08); reintroduce per fork once DB persistence layer is wired.

## Sub-docs

- [profile/README.md](profile/README.md) - avatar upload, name fields
- [profile/fields.md](profile/fields.md) - profiles table fields
- [security/README.md](security/README.md) - password change, email change

## Related Standards

- See `agent-os/standards/frontend/form-patterns.md`
- See `agent-os/standards/frontend/spacing-scale.md`
