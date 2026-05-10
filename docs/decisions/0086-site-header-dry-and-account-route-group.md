---
ID: ADR-0086
TITLE: SiteHeader DRY (hasSidebar + compact) and (account) route group without sidebar
AI_CONTEXT: Load when working on app shell, header, sidebar, route groups for authenticated layouts, or NavUser variants. Single source of truth for header composition across portal/admin/account.
DEPENDENCIES:
  - ./0047-portal-account-route.md
  - ../../agent-os/standards/frontend/sidebar-scroll-containment.md
  - ../../agent-os/standards/frontend/navigation-patterns.md
TECH: [nextjs, design]
---

# 0086. SiteHeader DRY and (account) route group without sidebar

**Date:** 2026-05-10
**Status:** accepted

## Context

Three coupled UI architecture decisions emerged from a single refactor:

1. `/account` lived inside `(app)/` which forces `SidebarProvider + AppSidebar`. Account is a settings-style sub-flow that does not need primary navigation.
2. `SiteHeader` had divergent code paths: breadcrumb header with sidebar trigger for portal/admin, separate logo header for marketing. Risk of fork to N variants as new layouts arrive.
3. `CommandIcon` (from lucide) was used as the brand mark in `AppSidebar`. It is shadcn scaffolding from demos, not a brand decision. Marketing pages already used `ParetoLogo`.

Mobile also had a latent bug: in `SiteHeaderWithSidebar`, the avatar render condition was `state === "collapsed" && !isMobile`. The mobile sidebar is `offcanvas` (Sheet), so `isMobile = true` blocked the avatar from ever rendering in the header. Users on mobile had no way to reach the user menu unless they opened the sidebar Sheet.

## Decisions

### D1. Account moves to a dedicated `(account)` route group

```
apps/web/app/
  (app)/         -> SidebarProvider + AppSidebar + SiteHeader hasSidebar=true
  (account)/     -> SiteHeader hasSidebar=false, no sidebar, h-svh wrapper
```

URLs unchanged (`/account`), route groups are URL-invisible. There are no `/portal/account` or `/admin/account` URLs; account has always lived at `/account` only.

Future settings-style sub-flows (billing, security, organization) should land in `(account)/` or follow the same pattern. The deciding rule: **does this view need primary nav, or is it a self-contained settings sub-flow?** If the latter, no sidebar.

### D2. `SiteHeader` is the single header component with two props

```tsx
<SiteHeader user role hasSidebar appName />
```

- `hasSidebar=true` -> renders `SiteHeaderWithSidebar` (trigger + breadcrumbs, compact NavUser when sidebar collapsed or mobile)
- `hasSidebar=false` -> renders `SiteHeaderStandalone` (ParetoLogo + appName link, compact NavUser always)

Both variants live in the same file; layouts pick via prop. New layouts MUST consume `SiteHeader`; do not fork a third variant.

**Compact mode rule (NavUserMenu):** when compact, render avatar + chevron only (no name/email, no mobile split). The mobile-specific `NavUserMobile` component is only used in **non-compact** placements (currently only the desktop sidebar footer at full width). In headers, compact is universal across viewports because the header has no room for name/email at any width.

### D3. `ParetoLogo` is the brand mark everywhere

Replace `CommandIcon` in `AppSidebar` with `ParetoLogo`. Marketing, sidebar, and standalone header now share the same brand mark. `CommandIcon` was a shadcn demo placeholder, not a design recommendation.

### D4. Mobile avatar visibility fix

```tsx
const showNavUser = user !== null && role !== null && (isMobile || state === "collapsed");
```

Mobile sidebar is always offcanvas Sheet (closed by default), so the avatar must always render in the header on mobile. Desktop keeps the prior behavior (show only when sidebar collapsed to avoid duplicating the avatar between header and sidebar footer).

Accepted edge case: when the mobile Sheet is open, the avatar is visible in both the header and the sidebar footer simultaneously. Subscribing to internal Sheet state to hide one is not worth the coupling cost.

## Consequences

**Positive**
- One header component, two variants, predictable prop contract for forks.
- Account (and future settings sub-flows) get a focused layout without primary nav noise.
- Brand mark consistent across the entire authenticated + marketing surface.
- Mobile avatar reachable from header regardless of sidebar state.

**Negative**
- Adding a third header variant (e.g., marketing-authenticated with a custom CTA) requires extending `SiteHeader` with a new mode, not creating a parallel component. Acceptable: deliberate friction prevents drift.
- `(account)` group adds a folder layer for forks that may not use it. Mitigated by clear ADR + standard reference.

## Implementation notes

- `SiteHeaderStandalone` does NOT show breadcrumbs (only logo + app name). Account is a self-contained sub-flow; breadcrumbs were noise.
- `(account)/layout.tsx` wraps header + main in `<div className="flex h-svh flex-col overflow-hidden">` because there is no `SidebarProvider` to provide height containment (see `sidebar-scroll-containment` standard).
- `appName?.trim() || MARKETING_LOGO.title` guards against empty strings in `app_settings.app_name`.
- `ParetoLogo` includes `aria-hidden="true"` internally, so the logo `<Link>` gets its accessible name from the visible `<span>` text; no `aria-label` needed.

## Future propagation

If a third layout pattern emerges that does not fit `hasSidebar={true|false}` (e.g., split-pane editor with custom chrome), capture the new variant via a standard before adding a prop. Avoid boolean-prop explosion.
