# Admin Portal QA Plan — 2026-05-09

## Scope

Autonomous E2E tests for all admin portal routes. Runs against local dev server on
`http://localhost:3000`. Uses seed credentials and ephemeral target users.

## Routes verified (per CLAUDE.md)

| Route | Status |
|---|---|
| `/admin/users` | covered by admin-users.mjs |
| `/admin/audit-logs` | covered by admin-audit-logs.mjs |
| `/admin/settings` | covered by admin-settings.mjs |
| `/admin/dashboard` | redirect — page.tsx is a redirect to /admin/users |
| `/admin/account` | profile read — verified implicitly via auth |

## Test users

| Email | Role | Usage |
|---|---|---|
| `admin@test.com` | admin | actor for all admin actions |
| `member@test.com` | standard | RLS gate actor (read-only, never mutated) |
| `qa-admin-target-<ts>@example.com` | standard | ephemeral target for role change and deactivation |

## Scripts

| Script | Description |
|---|---|
| `scripts/qa/admin-users.mjs` | Login, list, search, change role, deactivate — verify DB + audit_logs |
| `scripts/qa/admin-audit-logs.mjs` | Login, navigate, filter, cursor pagination, row detail sheet |
| `scripts/qa/admin-settings.mjs` | Login, open settings, modify app name, assert persistence |
| `scripts/qa/admin-rls-gate.mjs` | Login as member, navigate to /admin/users, assert redirect + hidden nav |

## Assert checklist per script

- DOM: expected elements visible, error states absent
- DB: profile row and audit_log rows match mutations
- Console: no unexpected JS errors via `ab(['errors'])`
- Network: no unexpected 4xx/5xx via `ab(['network', 'requests', '--filter', '4..|5..'])`

## Security notes

- `requireRole("admin")` in `apps/web/app/(app)/admin/layout.tsx` redirects non-admins.
- RLS gate test verifies this at the HTTP level (redirect) and DOM level (nav link absent).
- Admin layout calls `requireActiveUser()` which does a DB round-trip; no JWT-only bypass risk.

## Cleanup strategy

- Start: `cleanupNamespace('qa-admin-target-')` removes any leaked users from prior runs.
- End: same cleanup in finally block.
- Seed users (`admin@test.com`, `member@test.com`, `owner@test.com`) are never mutated.
