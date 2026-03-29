---
ID: ADR-0032
TITLE: Proxy Layer Is JWT-Only, No DB Round-Trips
AI_CONTEXT: Load when modifying proxy.ts, adding route protection, or considering deactivation/role checks at the request level
DEPENDENCIES:
  - decisions/0031-consent-recording-architecture.md
---

# 0032. Proxy Layer Is JWT-Only, No DB Round-Trips

**Date:** 2026-03-29
**Status:** accepted

## Context and Problem Statement

Next.js 16 uses `proxy.ts` (replacing `middleware.ts`) to run on every request. The project needs to protect routes from unauthenticated access while also supporting deactivated-user detection and role-based access control. Adding DB calls to the proxy would provide the most comprehensive protection at the earliest point, but would add latency to every single request including static assets and API routes.

## Considered Options

- **JWT-only proxy with Server Component guards** — `proxy.ts` calls `getClaims()` (decodes JWT locally, no network), redirects unauthenticated users. Deactivation and role checks happen in Server Component guards (`requireActiveUser`, `requireRole`) which make a single DB round-trip per page render.
- **DB-aware proxy** — `proxy.ts` calls `getUser()` or a custom RPC on every request to check session validity, deactivation status, and roles before allowing the request through.

## Decision Outcome

**Chosen:** JWT-only proxy with Server Component guards — the proxy stays stateless and fast (sub-millisecond JWT decode). DB-dependent checks are pushed to the rendering layer where they run once per page load, not once per request.

### Consequences

- Every request stays fast: no DB connection pool pressure from proxy-level queries
- Deactivated users with valid JWTs can reach Server Components before being redirected (acceptable: the guard runs before any data is rendered)
- Role checks cannot happen at the routing level; each protected page must call the appropriate guard explicitly
- `proxy.ts` must never import `createClient` from `lib/supabase/server.ts` or call any method that triggers a network request
