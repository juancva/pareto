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

| Tab           | Status      | Components                                        | Content                                                                                  |
| ------------- | ----------- | ------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Profile       | Implemented | `ProfileForm`, `DangerZone`                       | Personal information section + Danger Zone card                                          |
| Security      | Implemented | `PasswordForm`, `EmailChangeForm`, `SessionsList` | Password, email change, session management                                               |
| Notifications | Implemented | `NotificationsTab`                                | 3-category Switch UI (Activity, Updates, Account). DB persistence is a fork enhancement. |
| Files         | Stub        | `FilesTab`                                        | Not yet implemented                                                                      |

## Layout pattern

Each tab uses `space-y-8` to separate sections. Sections are wrapped in `<section aria-labelledby>` with an `<h3>` heading. Between independent sections, a `<Separator />` creates visual separation.

The Danger Zone sits inside a `<Card className="border-destructive">` with `CardHeader` + `CardContent`, placed below a Separator at the bottom of the Profile tab.

## Server component

`app/(app)/portal/account/page.tsx` fetches the authenticated user via `getClaims()` and the profile via an RPC before rendering `AccountTabs` with `initialFirstName`, `initialLastName`, `avatarUrl`, `email`, and `userId` props.

## What is NOT implemented

- **Notifications tab DB persistence:** `NotificationsTab` renders a complete Switch-based preference UI but preferences are not persisted to the DB. Fork enhancement: create a `notification_preferences` table, RPC, and wire switches via `useMutation`.
- **Files tab:** `FilesTab` renders a stub.
- **2FA:** No TOTP or backup-codes flow implemented.
- **Account deactivation backend:** The dialog UI exists in `DangerZone` but the RPC call (`deactivate_my_account`) is stubbed with a TODO (task 1C-2).

## Sub-docs

- [profile/README.md](profile/README.md) — avatar upload, name fields, danger zone
- [profile/fields.md](profile/fields.md) — profiles table fields
- [security/README.md](security/README.md) — password change, email change, session management

## Related Standards

- See `agent-os/standards/frontend/form-patterns.md`
- See `agent-os/standards/frontend/spacing-scale.md`
