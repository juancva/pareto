---
TITLE: Admin Portal (hub)
AI_CONTEXT: Load FIRST when orienting to any admin work in this template. Index of admin flows, personas, journey map, and link to deep docs.
DEPENDENCIES:
  - ../../context/domain-rules/roles-permissions.md
TECH:
  - nextjs
  - supabase
STATUS: not-implemented
---

# Admin Portal

Hub doc for the admin surface of this template. Placeholder routes are shipped; business logic is intentionally left for forks. Use this file to orient, then dive into the per-domain docs below.

## User stories

- As a **super admin**, I want to list all users with search and role filters, so I can find and act on any account quickly without scanning raw DB rows.
- As a **super admin**, I want to update a user's `app_role` or deactivate their account from the UI, so I can enforce access policy without touching the database directly.
- As a **support admin**, I want to view an audit log for a specific user, so I can trace what happened when investigating a complaint or incident.
- As a **support admin**, I want to navigate to a user detail view and see their profile, role, and recent activity in one screen, so I can resolve support tickets without switching tools.
- As a **fork maintainer**, I want admin routes gated by `app_role` at the layout level (not per-page), so new admin pages I add are protected automatically without per-route guards.

## Journey map: list users -> act on user (happy path)

```
+-------------------+    +-------------------+    +--------------------+    +-------------------+
|  /admin/users     | -> |  search + filter  | -> |  user row click    | -> |  user detail view |
|  (server route)   |    |  (debounced RPC)  |    |  (opens sheet or   |    |  profile, role,   |
|                   |    |                   |    |   navigates)       |    |  audit activity   |
+-------------------+    +-------------------+    +--------------------+    +-------------------+
                                                                                      |
                                                                    +-----------------+-----------------+
                                                                    |                                   |
                                                              +------------------+         +------------------+
                                                              |  update role     |         |  deactivate /    |
                                                              |  (RPC mutation   |         |  soft-delete     |
                                                              |   + toast)       |         |  (RPC + confirm) |
                                                              +------------------+         +------------------+
                                                                    |
                                                                    v
                                                              +------------------+
                                                              |  audit log entry |
                                                              |  auto-created    |
                                                              |  (DB trigger)    |
                                                              +------------------+
```

Failure branches: RPC returns error on role update -> toast error, no state change; deactivate conflicts with active session -> show warning, require confirmation; search returns 0 results -> empty state with "clear filters" CTA.

## Status at a glance

| Domain | Status | Where it lives | Deep doc |
| ------ | ------ | -------------- | -------- |
| Dashboard | placeholder | `apps/web/app/(app)/admin/dashboard/` | (in-progress) |
| User management | not-implemented | `apps/web/app/(app)/admin/users/` | [`user-management/`](./user-management/) |
| App settings | not-implemented | `apps/web/app/(app)/admin/settings/` | [`app-settings/`](./app-settings/) |
| Role management | not-implemented | gated by `app_role` in `(app)/admin/layout` | [`role-management/`](./role-management/) |
| Email templates | not-implemented | scaffold only | [`email-templates/`](./email-templates/) |

## Routes shipped as placeholders

- `/admin/dashboard` (web: `apps/web/app/(app)/admin/dashboard/page.tsx` + `components/dashboard/dashboard-home.tsx`; mobile: `apps/mobile/src/app/(app)/admin/dashboard.tsx`). Welcome screen for admins; no data, no business logic. Role gating is enforced one level up in `(app)/admin/layout` (web) and `admin/_layout.tsx` (mobile). Tested for routing only (`apps/mobile/__tests__/admin/dashboard.test.tsx`). Forks replace `DashboardHome` (and its mobile mirror) with their own admin landing once they have something real to show.

## Access control

Role gating happens at the layout level (`(app)/admin/layout.tsx`), not per-page. Any route added under `(app)/admin/` is protected automatically. `app_role = 'admin'` is required; check is done server-side via `get_my_profile` RPC. Standard users hitting an admin route are redirected to `DEFAULT_AUTHENTICATED_ROUTE`.

Source of truth: [`../../context/domain-rules/roles-permissions.md`](../../context/domain-rules/roles-permissions.md).

## Tests

- Routing and role-gating tests live in `apps/web/tests/unit/admin/` (layout redirect, role check).
- Mobile admin dashboard has RNTL routing coverage under `apps/mobile/__tests__/admin/`.
- Gap: no end-to-end test for user management mutations (role update, deactivate). Forks that implement those flows should add P1 tests.
- Tier definitions, commands, and gap list: [`../../qa/testing-strategy.md`](../../qa/testing-strategy.md).

## Related ADRs

- ADR-0083: admin settings cleanup (tab structure and scope)
- Plus: any ADR under [`../../decisions/`](../../decisions/) tagged `admin` or `roles`.

## Related standards

- `.claude/skills/project-standards/reference/supabase-rpc-rls.md`: RLS patterns for admin-scoped tables.
- `.claude/skills/project-standards/reference/backend-layers.md`: RPC-first for all admin mutations.

## When to use which deep doc

- Listing or searching users -> [`user-management/`](./user-management/)
- CRUD for global config -> [`app-settings/`](./app-settings/)
- Assigning or revoking roles -> [`role-management/`](./role-management/)
- Managing transactional email templates -> [`email-templates/`](./email-templates/)
