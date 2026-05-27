---
ID: ADR-0113
TITLE: Canonical Data-Fetching Pattern (queryOptions Factory + RSC Prefetch)
AI_CONTEXT: Load when fetching data in a page or hook, creating an entity query, choosing between RSC-only / RSC-prefetch+hydration / client-only, writing a queryOptions factory in packages/hooks/src/queries/, prefetching with HydrationBoundary, or matching a server prefetch queryKey to a client useQuery. Records why every entity uses one server-safe queryOptions factory shared by the RSC prefetch and the thin browser hook.
DEPENDENCIES:
  - docs/decisions/0088-entity-hook-ssot.md
TECH: [nextjs, react-query, supabase]
---

# 0113. Canonical Data-Fetching Pattern (queryOptions Factory + RSC Prefetch)

**Date:** 2026-05-26
**Status:** accepted

## Context and Problem Statement

Data fetching had drifted across the template. Some entities mapped raw RPC rows
(snake_case) to camelCase DTOs only inside the browser hook, so a Server Component
that wanted to prefetch had two bad options: skip the cache (skeleton flash on
first paint) or re-implement the mapping (risking snake_case/camelCase drift, the
exact bug that hit the legal admin page, branch `fix/legal-admin-dto-mapping`).
Hooks carried fetch logic + mapping + realtime + `placeholderData` inline, so there
was no server-safe way to share the query definition. The `data-fetching-canonical`
session (Phases 0-5) standardized every entity (legal, profile, app-settings,
notification-flags, notifications, admin-users, admin-audit-logs) onto one pattern.

## Considered Options

- **queryOptions factory shared by RSC + hook (chosen)** -- one server-safe module per entity exports types + mapper + `xQueryOptions(client, params?)`; both the server prefetch and the browser hook import it.
- **initialData prop threaded from the page** -- the RSC fetches and passes raw data down as props. Rejected: scatters the payload through the tree and re-introduces the shape-drift risk; the client cache still cold-starts.
- **Status quo (browser-only hooks)** -- keep fetch + mapping inside `use-<entity>.ts`. Rejected: no server prefetch possible, skeleton on every list page, mapping not reusable by RSC.

## Decision Outcome

**Chosen:** the queryOptions factory as SSoT. Five rules:

1. **Factory module per entity.** `packages/hooks/src/queries/<entity>.ts` (NO `"use client"`) exports raw + DTO types, `mapper(raw, client)`, and `xQueryOptions(client, params?)` built with `queryOptions()`. Param normalization (defaults) lives INSIDE the factory so the `queryKey` is byte-identical on server and client. The thin hook = `useRealtimeChannel(...)` + `useQuery(xQueryOptions(createClient(), params))`.
2. **3-tier decision tree for WHERE fetching lives.** RSC-only (static one-shot); Hybrid (RSC prefetch + `HydrationBoundary` + client hook, the DEFAULT for lists/admin tables); Client-only (behind an interaction). Documented in `global/data-fetching-strategy`.
3. **Shared nuqs param SSoT.** For Hybrid pages with URL filters, a `search-params.ts` module (NO `"use client"`) exports the nuqs parser map + a `toXParams` mapper consumed by BOTH the client `useQueryStates` and the server `createLoader`, so the prefetch `queryKey` matches the client exactly. Skipping this lands the prefetch on a different cache slot (wasted prefetch + skeleton): the "shape-match footgun".
4. **The "use client" wall.** Factory modules MUST NOT carry `"use client"` or import `next/headers` / a cookie-bound server client; the client is passed as an argument (`ParetoClient`). `"use client"` lives only on the thin hook.
5. **HydrationBoundary over initialData.** Seed the exact cache slot the hook reads via `prefetchQuery` + `dehydrate` + `HydrationBoundary`, not an `initialData` prop.

### Consequences

- Every list/admin page server-renders its first paint. Verified in the browser: admin users + audit-logs render rows server-side, no skeleton, dehydrated cache present, including a filtered URL (`?role=admin`).
- New entities follow a fixed recipe (`global/entity-hook-ssot` "Adding a new entity").
- Drift is structurally impossible: one mapper and one `queryKey` definition per entity, shared by server and client.
- Trade-off: Hybrid pages `await` the RPC on the server (TTFB includes the query) instead of streaming a skeleton. Acceptable for authed admin pages; use Client-only for data behind interaction where TTFB matters more.

## Governance shipped alongside

- New standard: `agent-os/standards/global/data-fetching-strategy.md` (HOW/WHERE SSoT).
- Extended `agent-os/standards/global/entity-hook-ssot.md`: factory/thin-hook split, "use client" wall, no raw DTO cast, HydrationBoundary over initialData.
- Hardened `.claude/rules/entity-hook-ssot.md`: Trigger B flags a raw `as <Entity>` cast in a Server Component without the canonical mapper.

## Reference implementations

- Factories: `packages/hooks/src/queries/{legal,admin-users,admin-audit-logs}.ts`
- Pages: `apps/web/app/(app)/admin/{settings,users,audit-logs}/page.tsx`
- Shared params: `apps/web/app/(app)/admin/users/search-params.ts`
