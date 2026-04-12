---
ID: ADR-0066
TITLE: Sticky Toolbar Pattern For Data Tables And Tabbed Settings
AI_CONTEXT: SUPERSEDED 2026-04-12. Do NOT implement sticky toolbars. Toolbar and tab bars scroll with the page. Use border-border/40 border-b pb-6 for toolbar wrappers.
DEPENDENCIES: [agent-os/standards/frontend/modular-layout.md, agent-os/standards/frontend/content-area-layout.md, agent-os/standards/frontend/sidebar-scroll-containment.md]
---

# 66. Sticky Toolbar Pattern For Data Tables And Tabbed Settings

**Date:** 2026-04-10
**Status:** superseded (2026-04-12)

> **Superseded:** The sticky toolbar pattern was removed entirely on 2026-04-12. After UX review, the pattern felt visually disconnected (filter bar floating without page title context). The sidebar nav already provides persistent wayfinding, so sticky adds complexity without sufficient value for a boilerplate. Toolbar and tab bars now scroll with the page content. All 4 components reverted to `border-border/40 border-b pb-6`.

## Context and Problem Statement

Admin pages (Users, Audit logs, Settings) scrolled everything together: page title, description, separator, filters/tabs, and content all moved as one unit inside `<main id="main-content">`. On data-heavy pages (10K+ rows) users lost access to filters while scanning tables, and on tabbed settings the tab navigation disappeared forcing scroll-to-top to switch sections. The existing `frontend/modular-layout` standard documented sticky patterns but they were not implemented.

## Considered Options

- **Sticky toolbar only (filters or tabs), title scrolls away** -- breadcrumb in `SiteHeader` provides persistent wayfinding; industry convention (Supabase, Vercel, Linear, Notion).
- **Sticky entire header (title + description + separator + toolbar)** -- wastes ~160px of vertical space; duplicates breadcrumb wayfinding; hurts dense data scanning.
- **No sticky at all** -- status quo; forces scroll-to-top for every filter change.

## Decision Outcome

**Chosen:** Sticky toolbar only. Filter bars on data tables and tab bars on tabbed settings use `sticky top-0 z-10 border-b border-border/40 bg-background pb-4`. Page title + description scroll away. Scroll container is `<main id="main-content">` (not viewport), so `top-0` is relative to `<main>`.

Applied to 4 files: `apps/web/components/admin/admin-users-table.tsx`, `admin-audit-log-table.tsx`, `admin-settings-tabs.tsx`, `apps/web/components/account/account-tabs.tsx`. Standards updated: `frontend/modular-layout` (Position Conventions table + Sticky Toolbar Pattern block) and `frontend/content-area-layout` (new Sticky tab bar subsection).

### Consequences

- Filters and tabs stay reachable during long scrolls without scroll-to-top friction.
- `border-b border-border/40` gives static visual feedback when content scrolls behind (no JS needed).
- `pb-4` on the sticky wrapper absorbs the gap the parent flex container previously provided, so the split does not break spacing.
- Mobile viewports stack filters vertically (~120px sticky height); acceptable on 667px viewport but worth monitoring.
- Any ancestor adding `overflow-hidden` between `<main>` and the sticky element silently breaks the pattern (none today, but a future refactor risk).
