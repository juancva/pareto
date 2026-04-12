---
ID: ADR-0044
TITLE: App Shell Architecture with dashboard-01 and Portal Routing
AI_CONTEXT: Load when modifying the app shell, sidebar navigation, route structure, or adding new authenticated pages
DEPENDENCIES:
  - decisions/0026-ui-first-before-business-logic.md
  - decisions/0038-navigation-pattern-tabs-for-settings.md
---

# 0044. App Shell Architecture with dashboard-01 and Portal Routing

**Date:** 2026-03-29
**Status:** accepted

## Context and Problem Statement

Blueprint needed an authenticated app shell (sidebar + header) to replace the minimal header-only layout in `/protected`. Phase 4A design research evaluated sidebar blocks, admin layout patterns, and route naming conventions. The app shell must serve all authenticated users (regular + admin) with role-based navigation, and the route naming must be generic enough for a boilerplate targeting 23+ app types.

## Considered Options

- **dashboard-01 block as unified app shell** with `/portal` as home, admin items conditional in sidebar (Option A)
- **sidebar-07 standalone** with separate admin layout (Option B): two sidebar layouts, one for users and one for admins
- **Admin as Tabs page** (Option C): admin sections as tabs within a single `/admin` page, limited to ~5 tabs
- **`/dashboard` as home URL**: conventional SaaS naming
- **`/home` as home URL**: used by Stripe, ClickUp, Asana

## Decision Outcome

**Chosen:** dashboard-01 as unified app shell with `/portal` routing and conditional admin sidebar items.

dashboard-01 provides the complete shell (sidebar-07 + SiteHeader + DataTable patterns + nav-user) in a single install. All authenticated pages live inside this layout. Admin items appear conditionally based on user role. `/portal` chosen over `/dashboard` because "dashboard" implies metrics (too specific for a generic boilerplate); forks rename to whatever fits their domain.

### Consequences

- One layout to maintain (forks customize one sidebar config, not two)
- Adding admin pages is a sidebar item + route (no architectural change)
- `/portal` is unconventional but clear; forks will rename it
- Route restructure: `/protected` removed, `/portal` + `/account` + `/admin/*` inside sidebar layout
- Auth pages stay in `(auth)` route group without sidebar

### Route Structure

```
(app)/  sidebar layout (dashboard-01)
  /portal           home page post-login
  /account          account settings (Tabs per ADR-0038)
  /admin/users      user management (role=admin/owner)
  /admin/audit-logs  Audit Logs viewer (role=admin/owner)
  /admin/settings   admin settings (role=admin/owner)

(auth)/ no sidebar
  /login, /sign-up, /forgot-password, /update-password, /sign-up-success, /error

/ public landing page
```

### Sidebar Structure

```
MAIN (all authenticated):  Portal, Account
ADMIN (conditional):       Users, Audit Logs, Settings
FOOTER:                    nav-user (avatar + dropdown + logout)
```
