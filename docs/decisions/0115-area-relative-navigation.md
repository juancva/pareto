---
ID: ADR-0115
TITLE: Area-Relative Navigation (Admin/Portal Twin Routes)
AI_CONTEXT: Load when adding nav links, building new portal or admin routes, working on useNavState, breadcrumbs, or account/dashboard URL resolution. Records why Account and Dashboard have twin routes and why a single hook resolves all nav state.
DEPENDENCIES:
  - docs/decisions/0086-account-page-standalone-layout.md
TECH: [nextjs]
---

# 0115. Area-Relative Navigation (Admin/Portal Twin Routes)

**Date:** 2026-05-31
**Status:** accepted (breadcrumb rendering partially superseded by ADR-0116)

## Context and Problem Statement

The original account page lived at a single `/account` URL inside a standalone `(account)` route group
(ADR-0086). When an admin navigated to Account from the admin panel, they were pushed out of the admin
shell and into a full-page account layout with no admin sidebar. When they closed Account, they had to
navigate back to wherever they were in admin. The same problem existed for Dashboard: the admin landing
page was different from the portal landing page, but nav links had to guess which area the user was in.

A broader problem: each of the three nav surfaces (AppSidebar, NavUserMenu dropdown, NavUserMobile) had
its own `usePathname()` call and its own logic for deciding which link to show. "Admin Portal" and
"Portal" link visibility was defined three times with subtle divergence. Clicking "Account" always went
to `/account` regardless of the user's current area, which broke the shell-preservation intent of
ADR-0086.

The trigger that surfaced the root cause: permanent (`permanent: true`) redirects in `next.config.ts`
were sending `/portal/account` and `/admin/account` back to `/account` (a carryover from when those
paths had no page behind them). These hijacked the new twin routes silently. Unit tests do not exercise
Next.js redirects; only a running server reveals the behavior.

## Considered Options

- **Twin routes + single `useNavState` resolver (chosen):** create `/portal/account` and `/admin/account`
  (and `/admin/dashboard`) as separate `page.tsx` files that render one shared RSC. A single
  `useNavState(role)` hook owns all nav-state logic: area detection, switcher visibility, and URL
  resolution. Both `accountUrl` and `dashboardUrl` resolve to the area the user is currently in;
  on a neutral page, fall back to home area by role.

- **Single `/account` with shell-switching:** detect which shell the user came from (referrer or query
  param) and restore it on exit. Rejected: history-based shell detection is fragile (direct URL, back
  button, link share all break it), and there is no canonical "current shell" state the client can
  reliably read.

- **Navigation context provider:** a React context at the `(app)` layout level that tracks "current area"
  and exposes it to all nav components. Rejected: context adds indirection and a second source of truth
  alongside `usePathname`. The pathname IS the current area; reading it once in one hook is simpler.

## Decision Outcome

**Chosen:** twin routes + single `useNavState` hook.

### What was built

1. **`useNavState(role)`** (`apps/web/lib/hooks/use-nav-state.ts`): the single reader for nav state
   across sidebar and all header dropdowns. Returns `isOnAdmin`, `isOnPortal`, `showAdminLink`,
   `showPortalLink`, `accountUrl`, `dashboardUrl`. Resolution rule:
   `inAdminArea = isOnAdmin || (!isOnPortal && role === "admin")`. Current area wins; on a neutral page
   (marketing, legal) the hook falls back to home area by role.
   `showPortalLink = !isOnPortal && role !== "admin"` (standard users not in the portal see it,
   including on marketing pages where they need an "enter the app" affordance; admins never see it,
   amended 2026-05-31, see Lesson 3). `showAdminLink = role === "admin" && !isOnAdmin`.

2. **Area-relative Account twins:** `/portal/account` and `/admin/account` both render
   `AccountSettingsView`. The portal twin inherits `requireActiveUser()` from the `(app)` layout.
   The admin twin inherits `requireRole("admin")` from `app/(app)/admin/layout.tsx`. No logic lives
   in the page files; they differ only in metadata.

3. **Area-relative Dashboard twins:** `/portal/dashboard` (pre-existing) and `/admin/dashboard`
   complete the pattern for `dashboardUrl`. Each area now has a canonical home.

4. **`buildCrumbs(pathname)` + `<AppBreadcrumbs>`** (`lib/navigation/breadcrumbs.ts`,
   `components/app-breadcrumbs.tsx`): pure function + reusable component. The root portal/admin
   crumb links to that area's dashboard rather than the bare segment, so "Portal" navigates to
   `/portal/dashboard`, not a dead URL.

5. **`requireRole` default fix:** `requireRole` now defaults to `DEFAULT_AUTHENTICATED_ROUTE`
   (`/portal/dashboard`) on role mismatch, not to the marketing home.

6. **Redirect cleanup:** the `permanent: true` redirects from `/portal/account` and `/admin/account`
   to `/account` were removed from `next.config.ts`. They were the root cause of the hijacking.

### Consequences

- Admins clicking Account or Dashboard stay in the admin shell. Standard users stay in the portal shell.
- All three nav surfaces consume one `useNavState` call; no more per-component pathname checks.
- Adding a new nav link resolves its URL through `useNavState`, not inline logic.
- The legacy `/account` route still exists (route group `(account)`) for backward compatibility with
  direct URLs but no nav link points to it.
- Twin pages add two files per new dual-area feature, but each file is 10-15 lines (metadata only).

## Lessons / Gotchas

**1. Permanent redirects are a footgun for routes that might later need a page.**
`next.config.ts` had `permanent: true` (308) redirects sending `/portal/account` and `/admin/account`
back to `/account`. When twin pages were created, those redirects silently hijacked them. The server
returned 308 before Next.js ever reached the page. Unit tests do not hit the Next.js redirect layer;
only a running dev server reveals this. Rule: never use `permanent: true` for a redirect that might
be reversed. When adding a route, grep `next.config` for the path first.

**2. React key collisions in derived breadcrumb lists.**
The root crumb (e.g., "Portal") and the page crumb on the dashboard itself share the same `href`
(`/portal/dashboard`). Keying by `href` produces a duplicate key warning. Key breadcrumb items by
their position index, not by value.

**3. Portal link is standard-only (amended 2026-05-31).**
The original `showPortalLink = !isOnPortal` showed the Portal entry to every role, including admins
on neutral or admin pages. That routed an admin into the standard-user portal area. The portal route
is the standard user's home; admins navigate via the Admin Portal link only. Gated to
`role !== "admin"`. The standard-user affordance (enter the app from a neutral page) is unchanged.
Tests updated in `use-nav-state.test.ts` and `use-nav-menu-items.test.ts`.

## Implementing standard

`agent-os/standards/frontend/navigation-patterns.md` Pattern 5 documents the HOW: twin routes,
single hook, current-area-wins fallback. This ADR records the WHY and the lessons.

## Revisit triggers

This ADR should be reconsidered when:

1. The app gains a third authenticated shell (e.g., a `seller/` or `operator/` area) that also
   needs area-relative Account/Dashboard links. The current two-area model hardcodes the
   `inAdminArea` boolean; a third area would need a richer `currentArea` enum.
2. The `(account)` route group (`/account`) is removed entirely and the legacy URL needs a
   permanent redirect; at that point `ACCOUNT_ROUTE` can be deleted.
