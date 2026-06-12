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

The account page lives at `/portal/account` and renders `AccountTabs` — a client component that manages tab state via URL params (`?tab=profile|security|appearance`) using nuqs with `history: "replace"`.

## User stories

- As an **authenticated user**, I want to update my avatar and display name on the Profile tab, so my account reflects my current identity across the app.
- As an **authenticated user**, I want to change my password with re-authentication, so I can update credentials securely without contacting support.
- As an **authenticated user**, I want to change my email address with a confirmation flow, so the update only takes effect after I verify the new address.
- As an **authenticated user**, I want to switch between light, dark, and system themes and have my preference persisted, so the app looks consistent across sessions and devices.
- As a **fork maintainer**, I want to clearly see which tabs are not yet implemented (2FA, notifications, danger zone), so I can prioritize and reintroduce them without guessing what was removed.

## Journey map: edit profile name (happy path)

```
+-------------------+    +--------------------+    +------------------+
|  /portal/account  | -> |  Profile tab       | -> |  name field      |
|  (server page)    |    |  (default ?tab)    |    |  (edit + save)   |
+-------------------+    +--------------------+    +------------------+
         |                                                  |
  get_my_profile                                    updateProfile.mutate
  RPC (prefetch)                                    (first/last name)
                                                            |
                                                            v
                                              +-------------------------+
                                              |  toast confirmation     |
                                              |  + realtime sync        |
                                              +-------------------------+
```

Failure branches: RPC error on prefetch -> page renders with empty initial values; save mutation failure -> inline error toast; avatar upload exceeds 5 MB or wrong format -> inline error below avatar.

## Tab structure

| Tab        | Status      | Components                                | Content                                                                                   |
| ---------- | ----------- | ----------------------------------------- | ----------------------------------------------------------------------------------------- |
| Profile    | Implemented | `ProfileForm`                             | Avatar upload + first/last name fields                                                    |
| Security   | Implemented | `ChangePasswordDialog`, `ChangeEmailDialog` | Password change (re-auth + signOut others) and email change (re-auth + email confirm)    |
| Appearance | Implemented | `AppearanceSettings`, `ThemeSync`         | Theme switcher (light/dark/system). Persists to `profiles.theme_preference` on every change. |

## Layout pattern

Each tab uses `space-y-8` to separate sections. Sections are wrapped in `<section aria-labelledby>` with an `<h3>` heading. Between independent sections, a `<Separator />` creates visual separation.

## Server component

`app/(app)/portal/account/page.tsx` fetches the authenticated user via `getClaims()` and the profile via `get_my_profile` RPC before rendering `AccountTabs` with `initialFirstName`, `initialLastName`, `avatarUrl`, `email`, `userId`, and `initialThemePreference` props. Theme hydration for the broader app shell is handled by `ThemeSync` (mounted in `(app)/layout.tsx`), not by the account page directly.

## What is NOT implemented

- **2FA:** No TOTP or backup-codes flow implemented.
- **Account deactivation backend:** UI (`DangerZone`) removed and RPC `deactivate_my_account` dropped 2026-05-08 via migration `20260508130000_drop_deactivate_my_account.sql`. Reintroduce as a fork-time decision once GDPR/cascade rules are defined.
- **Notifications tab:** Removed (2026-05-08); reintroduce per fork once DB persistence layer is wired.

## Tests

- Profile and security flows are covered at the unit/integration tier; see [`../../qa/testing-strategy.md`](../../qa/testing-strategy.md) for tier definitions and commands.
- Password change re-auth path has a dedicated test asserting `signOut({ scope: "others" })` is called on success.
- Avatar upload is exercised via integration test (storage mock + `updateProfile` mutation).
- Gap: email-change confirmation flow has no E2E test (Supabase email round-trip not yet mocked in CI).

## Sub-docs

- [profile/README.md](profile/README.md) - avatar upload, name fields
- [profile/fields.md](profile/fields.md) - profiles table fields
- [security/README.md](security/README.md) - password change, email change

## Related Standards

- See `.claude/skills/project-standards/reference/frontend-ui.md`
- See `.claude/skills/project-standards/reference/frontend-ui.md`
