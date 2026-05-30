# Data Fetching Strategy

Pick WHERE data fetching lives using the 3-tier decision tree below, then build it from ONE `queryOptions` factory per entity. The factory is the single source of truth shared by the server prefetch and the browser hook, so the cached shape and the cache key can never drift.

> **Enforced by:** Product-Minded Staff Engineer. Pairs with `entity-hook-ssot` (which owns WHO fetches each entity); this standard owns HOW the fetch is structured and WHERE it runs.

## 3-Tier Decision Tree

| Tier | Use when | Pattern |
|------|----------|---------|
| **RSC-only** | Static/one-shot data, no client interactivity, no realtime, no refetch | Server Component `await`s `supabase.rpc(...)` directly and renders. No React Query. |
| **Hybrid (DEFAULT for lists)** | Data needs client interactivity (filters, pagination, realtime) AND benefits from a server-rendered first paint | RSC `prefetchQuery` + `HydrationBoundary`, client `useQuery` via thin hook. Both call the SAME factory. |
| **Client-only** | Data behind an interaction (modal, lazy tab, "load more" panel) where a server prefetch would waste TTFB | Browser `useQuery` via the thin hook. No prefetch. |

- Admin tables and list pages are **Hybrid** by default: they have filters + realtime, and the user should see rows on first paint (no skeleton flash).
- "Could a user act on this data the moment it appears?" Yes -> needs React Query (Hybrid or Client-only). No -> RSC-only is enough.

## queryOptions Factory as SSoT

Every entity has ONE server-safe module `packages/hooks/src/queries/<entity>.ts` with NO `"use client"` directive. It exports: the raw + DTO types, a `mapper(raw, client)`, and `xQueryOptions(client, params?)`.

```ts
// packages/hooks/src/queries/admin-users.ts  (NO "use client")
import { queryOptions } from "@tanstack/react-query";
import type { ParetoClient } from "@pareto/db/types";

export function adminUsersQueryOptions(client: ParetoClient, params?: AdminUsersParams) {
  // Param defaults live HERE so the queryKey is identical on server and client.
  const filters = { page: params?.page ?? 1, pageSize: params?.pageSize ?? 20, /* ... */ };
  return queryOptions({
    queryKey: adminUsersKeys.list(filters),
    staleTime: CACHE_TIERS.FRESH,
    queryFn: async () => {
      const { data, error } = await client.rpc("get_admin_users", { /* ...filters */ });
      if (error) throw toAppError(error);
      return (data.data ?? []).map((r) => toAdminUser(r, client));
    },
    placeholderData: (prev) => prev, // client-only concern; prefetch ignores it
  });
}
```

The thin hook adds only realtime + the browser client:

```ts
// packages/hooks/src/use-admin-users.ts  ("use client")
export function useAdminUsers(params?: AdminUsersParams) {
  useRealtimeChannel({ channel: "admin-users-updates", event: "user_updated", invalidateKey: adminUsersKeys.all });
  return useQuery(adminUsersQueryOptions(createClient(), params));
}
```

The page prefetches with the SAME factory and a server client:

```ts
// apps/web/app/(app)/admin/users/page.tsx  (Server Component)
const queryClient = getQueryClient();
const supabase = await createClient();
await queryClient.prefetchQuery(adminUsersQueryOptions(supabase, params));
return <HydrationBoundary state={dehydrate(queryClient)}><AdminUsersTable /></HydrationBoundary>;
```

## The Shape-Match Footgun (CRITICAL)

If the page does NOT read the SAME params the client reads, the prefetch builds a DIFFERENT `queryKey`. The browser cache-misses, shows a skeleton, and refetches: the prefetch was wasted work AND the user still waits.

- Mitigation: extract a shared nuqs parser map in `search-params.ts` (NO `"use client"`) consumed by BOTH the client `useQueryStates` and the server `createLoader`, plus a shared `toXParams` mapper.
- Both sides feed the SAME `params` into the SAME factory, so the keys match byte for byte.

```ts
// apps/web/app/(app)/admin/users/search-params.ts  (NO "use client")
export const adminUsersSearchParams = { search: parseAsString.withDefault(""), "page-size": parseAsInteger.withDefault(10), /* ... */ };
export function toAdminUsersParams(state): AdminUsersParams { return { pageSize: state["page-size"], /* ... */ }; }
```

```ts
// client: useQueryStates(adminUsersSearchParams, { history: "replace" }) -> toAdminUsersParams(filters)
// server: createLoader(adminUsersSearchParams)(searchParams) -> toAdminUsersParams(state)
```

## The "use client" Wall

```ts
// BAD: factory module carries "use client" -> a Server Component cannot prefetch from it
"use client";
export function adminUsersQueryOptions(/* ... */) { /* ... */ }
```

- The `queries/<entity>.ts` factory module MUST NOT carry `"use client"`: Server Components import it for prefetch.
- It MUST NOT import `next/headers` or a cookie-bound server client. The Supabase client is always passed in as an argument (`ParetoClient` from `@pareto/db/types`).
- `"use client"` belongs ONLY on the thin hook file (`use-<entity>.ts`).

## HydrationBoundary over initialData

```ts
// GOOD: seed the exact cache slot the hook reads
<HydrationBoundary state={dehydrate(queryClient)}><Table /></HydrationBoundary>

// AVOID: initialData prop threaded through the tree
<Table initialData={rawRows} /> // scatters the payload, risks shape drift
```

- Prefer `prefetchQuery` + `dehydrate` + `HydrationBoundary`: it seeds the precise `queryKey` slot the hook reads, with the mapped DTO shape.
- `initialData` scatters the raw payload through props and re-introduces the shape-drift risk this whole pattern exists to kill.
- Use `initialData` ONLY when there is no QueryClient boundary available (rare).

## Does NOT cover

This standard covers the READ path (queries, prefetch, hydration). It does NOT cover:

- **Mutations:** use `useMutation` directly with `queryClient.invalidateQueries({ queryKey })` against the same key the factory produces. No mutation factory.
- **Infinite / cursor-paginated queries:** the factory pattern still applies, but use `infiniteQueryOptions` instead. See `database/cursor-pagination` for the cursor envelope.
- **Suspense / streaming:** orthogonal. Pair with `useSuspenseQuery` only when the page has a Suspense boundary; default is `useQuery`.
- **Server Actions:** out of scope (writes, not reads). See `global/backend-layer-selection` for when a Server Action is even valid.
- **Edge Function calls:** the factory can call them via `client.functions.invoke(...)`, but choose RPC first per `global/backend-layer-selection`.

## Enforcement

Path-scoped rule (auto-loaded for `apps/**`): `.claude/rules/entity-hook-ssot.md` (Trigger B detects raw `as <Entity>` casts in RSC without the mapper).

Reviewer agents that gate this standard:
- `frontend-reviewer`: every Hybrid page touches both server prefetch and client hook; verifies factory split, `"use client"` wall, shared nuqs SSoT.
- `db-reviewer`: when the diff adds/edits a `packages/hooks/src/queries/*.ts` file, checks queryFn shape + RPC contract.
- `code-reviewer`: catches `initialData` scatter and `next/headers` imports inside `packages/hooks/src/queries/**`.

Mechanical verification (grep heuristics; reviewer should run these on the diff):

```
# Critical: factory must NOT carry "use client" or import next/headers
grep -l "\"use client\"" packages/hooks/src/queries/         # MUST be empty
grep -l "from ['\"]next/headers" packages/hooks/src/queries/ # MUST be empty

# Critical: client/server must read same params
diff <(grep -E "^\s+(search|page|page-size|sort-by|sort-dir|role|status)" \
       apps/web/app/.../search-params.ts) \
     <(grep -E "useQueryStates" apps/web/components/.../<table>.tsx -A 5)

# Should-fix: prefer HydrationBoundary over initialData
grep -rn "initialData={" apps/web/app/                       # SHOULD be empty
```

## Violation severity

| Violation | Severity |
|---|---|
| Factory module carries `"use client"` | critical |
| Factory imports `next/headers` or `@/lib/supabase/server` | critical |
| RSC casts raw RPC response as `<DTO>` without the mapper | critical |
| Hybrid page reads different params than the client (no shared nuqs SSoT) | should-fix |
| Page uses `initialData` instead of `HydrationBoundary` | should-fix |
| Param defaults live in the page instead of the factory | should-fix |
| Browser hook missing `useRealtimeChannel` (mutable data) | critical (covered by `supabase/realtime-by-default`) |

## Skip when

- Marketing / static / public pages with no user-specific data: RSC-only is fine; no factory needed.
- One-shot reads inside a Server Action (those return raw data to a form; not cached).
- Test fixtures and storybook stories.

## Rules

- One `queries/<entity>.ts` factory per entity; both prefetch and hook consume it.
- Param normalization (defaults) lives INSIDE the factory so the `queryKey` is identical server and client.
- Factory module: NO `"use client"`, NO `next/headers`, client passed as argument.
- Hybrid pages MUST read the same params (shared nuqs SSoT) the client reads, or the prefetch is wasted.
- Prefer `HydrationBoundary` over `initialData`.
- See also: `global/entity-hook-ssot` for WHO owns each entity hook.
- See also: `supabase/realtime-by-default` for the realtime subscription in the thin hook.
- See also: `react-query/query-key-factory` for queryKey structure and `react-query/staletime-tiers` for staleTime choice.
- See also: `global/backend-layer-selection` for choosing RPC vs Edge Function as the data source.
- Reference: `packages/hooks/src/queries/{legal,admin-users,admin-audit-logs}.ts`, pages `apps/web/app/(app)/admin/{settings,users,audit-logs}/page.tsx`. ADR-0113.
```
