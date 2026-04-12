---
ID: ADR-0047
TITLE: Portal URL Structure: Nested Routes Under /portal/
AI_CONTEXT: Load when defining new authenticated routes, setting redirect targets, or adding sidebar nav items
DEPENDENCIES: ["decisions/0044-app-shell-dashboard-01-portal-routing.md"]
---

# 0047. Portal URL Structure: Nested Routes Under /portal/

**Date:** 2026-03-29
**Status:** accepted

## Context and Problem Statement

When restructuring the app shell (ADR-0044), the portal was a single page at `/portal`. Adding a second user-facing page (Account) required deciding whether authenticated routes should be nested under a common prefix or live at the root level. The choice affects breadcrumb derivation, sidebar active state logic, and the default post-login redirect.

## Considered Options

- **Nested under `/portal/`** — `/portal/dashboard`, `/portal/account`. All user-facing pages share a common URL prefix, enabling automatic breadcrumb generation from path segments.
- **Flat root routes** — `/dashboard`, `/account`. Simpler URLs but no shared prefix to derive hierarchy from.
- **Generic `/app/` prefix** — `/app/dashboard`, `/app/account`. Prefix exists but "app" adds no semantic value.

## Decision Outcome

**Chosen:** Nested under `/portal/` with `/portal/dashboard` as the post-login landing page.

- `DEFAULT_AUTHENTICATED_ROUTE = "/portal/dashboard"` (login redirects here, not to a settings page)
- `/portal/account` for user settings (mirrors how GitHub, Vercel structure user vs settings pages)
- `/admin/*` stays flat (`/admin/users`, `/admin/audit-logs`, `/admin/settings`) since admin is a separate concern
- `/portal` and `/account` kept as redirect shims for backward compatibility

### Consequences

- `SiteHeader` derives breadcrumbs directly from `usePathname()` segments — no per-page configuration needed
- Adding new user pages under `/portal/` automatically gets correct breadcrumb labels via `ROUTE_LABELS` map
- Sidebar active state for "Dashboard" and "Account" uses exact match (`pathname === item.url`), which is reliable with specific leaf URLs
- The `/portal` redirect shim means any hardcoded `/portal` links continue to work
