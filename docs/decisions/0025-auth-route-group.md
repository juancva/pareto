---
ID: ADR-0025
TITLE: Migrate Auth Pages to Route Group for Clean URLs
AI_CONTEXT: Load when modifying auth routes, adding new public pages, or changing proxy.ts route protection logic
DEPENDENCIES:
  - decisions/0022-posthog-optional-db-logging-default.md
---

# 0025. Migrate Auth Pages to Route Group for Clean URLs

**Date:** 2026-03-27
**Status:** accepted

## Context and Problem Statement

Auth pages lived under `app/auth/`, producing URLs like `/auth/login` and `/auth/sign-up`. Every auth page duplicated the same centering wrapper markup. SaaS boilerplates universally use route groups for layout isolation and cleaner URLs. The `/auth` prefix added no security value since `proxy.ts` handles route protection independently.

## Considered Options

- **Option A: (auth) route group only** — rename `app/auth/` to `app/(auth)/`, keep `app/protected/` as a regular folder, extract shared auth layout
- **Option B: Both (auth) and (protected) route groups** — also rename `app/protected/` to `app/(protected)/`
- **Option C: Keep current structure** — no route groups, leave `/auth/*` URLs as-is

## Decision Outcome

**Chosen:** Option A — auth-only route group. Option B was rejected because `app/(protected)/page.tsx` would serve at `/`, conflicting with the landing page `app/page.tsx`. A `(protected)` route group would require renaming internal pages (e.g., to `/dashboard`), which is scope creep for this change. Option C missed the layout isolation benefit that every fork needs.

### Consequences

- Auth URLs are clean (`/login`, `/sign-up`, `/forgot-password`) matching industry standard SaaS patterns
- Shared auth layout eliminates duplicate centering markup from 6 pages
- `proxy.ts` uses an explicit `PUBLIC_ROUTES` allowlist instead of `startsWith("/auth")`, which is more secure and maintainable
- Protected routes keep their `/protected/*` prefix; a future ADR can address removing it if needed
- Forks must add new public routes to the `PUBLIC_ROUTES` array in `proxy.ts` (previously they just had to nest under `/auth/`)
