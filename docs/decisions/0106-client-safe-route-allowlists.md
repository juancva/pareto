---
ID: ADR-0106
TITLE: Client-Safe Route Allowlists in lib/auth/routes.ts
AI_CONTEXT: Load when adding route constants (PUBLIC_AUTH_ROUTES, PUBLIC_ROUTES, PUBLIC_FILES), importing route helpers in Client Components, or touching lib/supabase/proxy.ts and lib/logging/. Prescribes that route allowlists live in lib/auth/routes.ts (client-safe), not co-located with server-only modules.
DEPENDENCIES:
  - ../../apps/web/lib/auth/routes.ts
  - ../../apps/web/lib/supabase/proxy.ts
TECH: [nextjs]
---

# 0106. Client-Safe Route Allowlists in lib/auth/routes.ts

**Date:** 2026-05-24
**Status:** accepted

## Context and Problem Statement

The production build failed with 6 errors after Client Components (`sign-up-form`, `login-form`, `oauth-buttons`) imported `PUBLIC_AUTH_ROUTES` from `lib/supabase/proxy.ts`. The proxy file imports `lib/logging/index.ts`, which carries `import "server-only"`. The transitive chain:

```
Client Component
  → lib/supabase/proxy.ts
  → lib/logging/index.ts
  → import "server-only"   ← triggers build error
```

Next.js App Router production build (Turbopack strict mode) rejects this chain with: "importing a module that depends on server-only. This API is only available in Server Components." The `pnpm dev` server did not surface the error because Turbopack is more permissive about module boundaries in development. The bug pre-existed for approximately 5 days undetected because `pnpm build` was not part of the CI pipeline at that point.

The route constants themselves (`PUBLIC_AUTH_ROUTES`, `PUBLIC_ROUTES`, `PUBLIC_FILES`, `isPublicRoute`, `isApiRoute`) have zero server-only dependencies. The problem was purely their co-location with a server-only module.

## Decision

Route allowlists live in `apps/web/lib/auth/routes.ts`, a client-safe module with zero server-only imports. The file is in the `auth` domain (routes are an auth concern: what is public vs. protected), not in the `supabase` domain (infrastructure).

`lib/supabase/proxy.ts` re-exports all constants from `lib/auth/routes.ts` for backward compatibility with existing import paths that point to proxy. No existing caller breaks.

Client Components import route constants directly from `@/lib/auth/routes` without touching the proxy layer.

## Alternatives Considered

**Remove `import "server-only"` from `lib/logging/index.ts`:** Defeats the guard. The logging module contains server-only Node APIs (`fs`, service-role Supabase client). Removing the guard would allow Client Components to silently import the logging module, causing runtime failures instead of build failures. Rejected.

**Duplicate route constants in a separate client-side file:** Same constants in two files creates drift risk. Over time the two copies diverge, producing hard-to-debug mismatches where a route is public in one context and protected in another. Rejected.

**Barrel re-export from `lib/supabase/` without the logging import:** A thin `lib/supabase/public-routes.ts` that only re-exports routes without pulling in logging. Rejected because it adds an indirection layer without fixing the root cause: the naming (`supabase/`) still suggests infrastructure ownership, and any future editor who adds a logging import to the barrel re-creates the bug.

**Alias via `tsconfig.json` path mapping:** Map `@/lib/supabase/proxy` to two separate entry points by environment. Rejected: Next.js does not support environment-conditional path aliases; the workaround requires a custom webpack resolver and breaks the build in different ways.

## Consequences

**Positive:**

- Client Components can import route constants safely without the server-only chain.
- `lib/auth/routes.ts` is semantically correct: route policy is an auth concern, not a Supabase infra concern.
- The module is thin and has no hidden dependencies; any future editor knows not to add server-only imports by reading the name and usage context.
- Forks inherit a documented pattern and an ADR explaining why the separation exists.

**Negative:**

- Two import paths now exist for the same constants (`lib/auth/routes` and `lib/supabase/proxy`). The proxy re-export is a backward-compat shim; it should not be used for new imports. Code review must flag new imports from `proxy.ts` that only need route constants.
- `lib/auth/routes.ts` must stay client-safe permanently. Any future addition (logging, cookies, server clients) violates the ADR and should be blocked at review.

## References

- Commits: `4290f4ff` (extract routes.ts), `0e58a48c` (remove resurrected client.ts duplicate)
- Exit report: `docs/qa/full-review-loop/2026-05-24-fork-readiness-exit-report.md`
- Knowledge capture: `docs/context/architecture/client-server-boundaries.md` (server-only re-export trap section)
- Related: `docs/context/architecture/client-server-boundaries.md` explains the general trap pattern; this ADR records the specific decision made in response.

## Revisit triggers

This ADR should be reopened (superseded by a new ADR) when:

1. The auth domain expands such that `lib/auth/routes.ts` needs server-side logic (e.g., dynamic route lists from DB). In that case, split into `routes.client.ts` and `routes.server.ts`.
2. Next.js introduces a native mechanism (config or directive) for declaring client-safe constants adjacent to server modules. If the framework handles the boundary, the manual extraction becomes unnecessary overhead.
