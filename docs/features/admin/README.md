---
TITLE: Admin Portal
AI_CONTEXT: Load when building admin UI, user management, or app settings.
DEPENDENCIES:
  - ../../context/domain-rules/roles-permissions.md
TECH:
  - nextjs
  - supabase
STATUS: not-implemented
---

# Admin Portal

Not implemented yet. Document here when the admin portal is built.

## What to Document

- User management: list, search, edit, deactivate, impersonate
- App settings CRUD: global configuration table and admin UI
- Role management: assign/revoke roles, role hierarchy
- Feature flags: enable/disable features from admin
- Analytics dashboard: key metrics, usage stats
- Email template management: CRUD for transactional templates

## Routes shipped as placeholders

- `/admin/dashboard` (web: `apps/web/app/(app)/admin/dashboard/page.tsx` + `components/dashboard/dashboard-home.tsx`; mobile: `apps/mobile/src/app/(app)/admin/dashboard.tsx`). Welcome screen for admins; no data, no business logic. Role gating is enforced one level up in `(app)/admin/layout` (web) and `admin/_layout.tsx` (mobile). Tested for routing only (`apps/mobile/__tests__/admin/dashboard.test.tsx`). Forks replace `DashboardHome` (and its mobile mirror) with their own admin landing once they have something real to show.

## Related Standards

- See `agent-os/standards/supabase/rls-pragmatic.md`
