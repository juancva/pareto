---
ID: ADR-0065
TITLE: Route Group Index Page Convention
AI_CONTEXT: Load when creating or reviewing Next.js App Router route groups with child routes
DEPENDENCIES: []
---

# 0065. Route Group Index Page Convention

**Date:** 2026-04-10
**Status:** accepted

## Context and Problem Statement

Next.js App Router route groups with a `layout.tsx` and child routes (e.g., `/legal/terms`, `/legal/privacy`) have no implicit index behavior. Visiting the parent path (e.g., `/legal`) directly results in "localhost sent an invalid response" because there is no `page.tsx` to render. This caused `/legal` to crash in Blueprint before being fixed.

## Considered Options

- **Redirect page.tsx** — create a `page.tsx` at the group root that calls `redirect()` to the default child route
- **Empty state page.tsx** — render a landing/index view listing available child routes
- **Leave undefined** — accept the crash as acceptable behavior for index-less route groups

## Decision Outcome

**Chosen:** Redirect page.tsx — every route group with child routes must have a sibling `page.tsx`. For groups with a clear default child, use `redirect()`. For groups with no obvious default, render a landing view.

Existing examples in the codebase:
- `apps/web/app/(app)/portal/page.tsx` → `redirect("/portal/dashboard")`
- `apps/web/app/legal/page.tsx` → `redirect("/legal/terms")`
- `apps/web/app/(app)/admin/page.tsx` → `redirect("/admin/users")`

### Consequences

- Visiting any route group root always results in a valid response
- Forkers must add their own index pages when adding new route groups
- Rule `apps/web/.claude/rules/route-group-index-guard.md` auto-flags missing index pages at creation time
