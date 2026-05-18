---
ID: ADR-0067
TITLE: Role-Aware Account Link Routing in Nav Dropdown
AI_CONTEXT: Load when deciding how the nav user menu Account link should route across user roles
DEPENDENCIES: []
---

# 0067. Role-Aware Account Link Routing in Nav Dropdown

**Date:** 2026-04-11
**Status:** accepted

## Context and Problem Statement

The nav user menu dropdown exposes an "Account" link accessible to all authenticated users.
Pareto supports two roles: `admin` and `standard`. Admin users operate primarily within
`/admin/*`; standard users within `/portal/*`. Sending all users to a single hardcoded route
(`/portal/account`) breaks the navigation context for admins who spend most of their time
in the admin area.

## Considered Options

- **Role-aware routing via separate /admin/account route** — admin → `/admin/account`
  (redirect to `/portal/account`); all other roles → `/portal/account` directly
- **Single route for all roles** — everyone goes to `/portal/account` regardless of current
  role or location
- **Duplicate account pages** — separate account page implementations under `/admin/account`
  and `/portal/account` with independent content

## Decision Outcome

**Chosen:** Role-aware routing via separate `/admin/account` route — admin users are routed
to `/admin/account`, which immediately redirects to `/portal/account`. This keeps the URL
space consistent (admins have a named entry point in their domain) without duplicating any
account page logic.

### Consequences

- Admins clicking Account stay contextually rooted in `/admin/*` before the redirect
- Single source of truth for account settings remains `/portal/account`
- Adding admin-specific account settings in the future only requires replacing the redirect
  in `/admin/account/page.tsx` with real content — no routing changes needed
- `ADMIN_ROUTES.account` is now a canonical constant; callers must not hardcode the path

## Amendment (2026-05-07)

**Behavior change:** `/admin/account` no longer uses a server redirect to `/portal/account`. Both `/portal/account` and `/admin/account` render the same account settings UI via shared server component [`AccountSettingsView`](../../apps/web/components/account/account-settings-view.tsx). The visible URL stays under `/admin/*` when the user navigates from admin.

**Nav:** The Account menu link is pathname-aware (`isOnAdmin`): on `/admin/*` it targets `/admin/account`; otherwise `/portal/account` (including admins browsing the portal).

**Note:** The 2026-04-11 decision text below remains as historical record; this amendment replaces only the redirect portion of the outcome in production.
