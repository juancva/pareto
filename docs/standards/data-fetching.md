# Data fetching

One pattern with two layers:

- **Factory** (`packages/hooks/src/queries/<entity>.ts`): server-safe core. Owns query key, RPC call, DTO mapping, and param defaults. Shared by RSC prefetch and the browser hook.
- **Thin hook** (`packages/hooks/src/use-<entity>.ts`): client wrapper. Adds `"use client"`, browser Supabase client, realtime subscription, and cache invalidation.

Every new entity requires BOTH files. Client code goes through the hook; RSC prefetch imports the factory directly. A component that reads the entity by another path misses the mapping, the avatar cache version or the live update.

---

## Tier decision

| Tier                           | When                                                                             | Pattern                                                                                                 |
| ------------------------------ | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| **RSC-only**                   | Static/one-shot data, no interactivity, no realtime                              | `await supabase.rpc(...)` directly in Server Component. No React Query.                                 |
| **Hybrid (DEFAULT for lists)** | Filters, pagination, or realtime AND benefit from server-rendered first paint    | RSC `prefetchQuery` + `HydrationBoundary`; client `useQuery` via thin hook. Both call the SAME factory. |
| **Client-only**                | Data behind an interaction (modal, lazy tab) where a server prefetch wastes TTFB | Browser `useQuery` via thin hook. No prefetch.                                                          |

Admin tables and list pages are **Hybrid** by default: they have filters + realtime, and the user should see rows on first paint.

---

## Factory module (server-safe core)

```ts
// packages/hooks/src/queries/admin-users.ts   ← NO "use client"
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod/v4";
import { parseReply } from "@repo/db/parse-reply";
import type { ParetoClient } from "@repo/db/types";

const adminUserPageSchema = offsetPageOf(z.object({ id: z.string() /* … */ }));

export function adminUsersQueryOptions(client: ParetoClient, params?: AdminUsersParams) {
  // ✅ Param defaults INSIDE the factory so queryKey is identical on server and client.
  const filters = { page: params?.page ?? 1, pageSize: params?.pageSize ?? 20 };
  return queryOptions({
    queryKey: adminUsersKeys.list(filters),
    staleTime: CACHE_TIERS.FRESH,
    queryFn: async () => {
      const { data, error } = await client.rpc("get_admin_users", filters);
      if (error) throw toAppError(error);
      const page = parseReply(adminUserPageSchema, data, "get_admin_users");
      return page.data.map((row) => toAdminUser(row, client));
    },
    placeholderData: (prev) => prev,
  });
}
```

**Inviolable factory constraints:**

- ✅ An RPC that returns `Json` goes through `parseReply(schema, data, "rpc_name")`, never through `as`. The schema lives in the factory of its entity and the row type is `z.infer` of it. A bad reply becomes an `unexpected` error that names the fields, not their values. RPCs that return a table already have generated types: do not parse them.
- ❌ `"use client"` in `packages/hooks/src/queries/*.ts`, breaks RSC import (critical).
- ❌ `import` from `next/headers` or any cookie-bound server client, same reason (critical).
- ✅ Client is always passed in as `ParetoClient` argument, never imported.
- ✅ Param defaults (page, pageSize, etc.) live INSIDE the factory. If they live in the page, the server and client build different `queryKey`s, the prefetch is wasted, and the user sees a skeleton flash.

---

## Thin hook (client wrapper)

```ts
// packages/hooks/src/use-admin-users.ts   ← "use client"
"use client";
export function useAdminUsers(params?: AdminUsersParams) {
  useRealtimeChannel({
    channel: "admin-users-updates",
    event: "user_updated",
    invalidateKey: adminUsersKeys.all,
  });
  return useQuery(adminUsersQueryOptions(createClient(), params));
}
```

The hook adds exactly three things the factory cannot: `"use client"` boundary, a browser-bound Supabase client, and the realtime subscription. No mapping logic, no param defaults, no queryKey duplication.

When one event refreshes several hooks used all over an area, the subscription is a hook of its own that the layout of that area mounts once: `useRealtimeOrganizations` in `portal/layout.tsx`. Otherwise each component would read everything again on every event.

---

## Hybrid page: RSC prefetch + HydrationBoundary

```ts
// apps/web/app/(app)/admin/users/page.tsx  (Server Component)
const queryClient = getQueryClient();
const supabase = await createClient();
await queryClient.prefetchQuery(adminUsersQueryOptions(supabase, params));
return (
  <HydrationBoundary state={dehydrate(queryClient)}>
    <AdminUsersTable />
  </HydrationBoundary>
);
```

```ts
// ❌ AVOID: threading raw rows as initialData
<AdminUsersTable initialData={rawRows} />
// Scatters raw payload, reintroduces shape-drift, breaks when the DTO shape changes.
```

`HydrationBoundary` seeds the exact `queryKey` slot the hook reads, already mapped to the DTO shape. `initialData` is only acceptable when there is no `QueryClient` boundary available (rare).

---

## Shape-match footgun: shared nuqs SSoT (CRITICAL)

If the RSC page reads different URL params than the client component, they build different `queryKey`s. The prefetch is wasted; the browser cache-misses and shows a skeleton.

**Fix:** extract a shared nuqs param map with NO `"use client"` at `apps/web/app/(app)/{route}/search-params.ts`. Export a const of nuqs parsers and a `toXParams(state)` mapper. Server reads via `createLoader(params)(searchParams)`; client reads via `useQueryStates(params)`. Both call `toXParams(state)` and pass the result into the same factory, keys match byte for byte.

---

## Query key factory

Keys live in `packages/hooks/src/queries/<entity>.ts` alongside the factory, using a hierarchical factory object:

```ts
// ✅ GOOD
export const adminUsersKeys = {
  all: ["admin-users"] as const,
  list: (filters: AdminUsersParams) => [...adminUsersKeys.all, "list", filters] as const,
};

// ❌ BAD: inline arrays
queryKey: ["admin", "users", page, search];
```

- Keys are hierarchical: `[scope, resource, ...params]`; filters go as the LAST element (object), never spread.
- The key of an organization's data starts with `organizationKeys.one(organizationId)`: that prefix is what gets cleared when the person loses access.
- ONE `queryFn` per key. Two hooks sharing the same key with different `queryFn`s cause cache collisions.
- Use `select` for consumer-specific transforms of the shared queryFn result.

---

## Cache freshness: CACHE_TIERS

Import from `packages/hooks/src/query-config.ts`. Never inline numeric milliseconds.

```ts
import { CACHE_TIERS } from "@repo/hooks";
// ✅ GOOD
staleTime: CACHE_TIERS.FRESH;

// ❌ BAD
staleTime: 30000;
```

Tier names and values are the code SSoT: `packages/hooks/src/query-config.ts`. Do not copy tier values here; consult that file.

Assignment guide:

| Data type                        | Tier                                    |
| -------------------------------- | --------------------------------------- |
| Realtime-subscribed              | `REALTIME` (0), channel handles updates |
| Admin lists, active sessions     | `FRESH`                                 |
| Search results, user data        | `STANDARD`                              |
| Settings, feature flags, lookups | `STABLE`                                |
| Inactive query memory            | `GC` (gcTime only)                      |

Additional React Query defaults: `retry: 1`; `placeholderData: (prev) => prev` on paginated/search hooks for perceived speed.

---

## Search hook: debounce + minLength guard

```ts
const { data } = useQuery({
  queryKey: adminUsersKeys.list({ search: debouncedSearch, ...filters }),
  queryFn: ({ signal }) => fetchAdminUsers({ search: debouncedSearch, signal }),
  enabled: debouncedSearch.length === 0 || debouncedSearch.length >= 3,
  placeholderData: (prev) => prev, // ✅ keeps previous results; prevents SearchInput focus loss
});
```

- Debounce: 300-500ms before updating `queryKey`.
- `minLength=3`: skip queries for 1-2 character inputs (`enabled` condition above).
- `placeholderData: (prev) => prev`: keeps the previous page visible while the new query loads, so the search input does not lose focus from a re-render.

---

## DTO mapping: no raw casts in RSC

❌ `const users = rawRows as AdminUser[]`, snake_case/camelCase drift, fields silently `undefined`.
✅ `await queryClient.prefetchQuery(adminUsersQueryOptions(client, params))`: the factory parses and maps the rows, and its mapper stays private.

Never duplicate mapping logic in the page.

The mapper also turns a stored file path into its public URL with `getPublicStorageUrl()`, so no component builds storage URLs. A file in a private bucket stays a path in the DTO, and its consumer asks for a signed URL when it needs one, because signed URLs expire inside the cache.

Two hooks never share a `queryKey` with different `queryFn`s: they overwrite each other's cache. Derive with `select` instead.

---

## Mutation input validation (Zod at the boundary)

Validate mutation inputs with Zod at the system boundary (form submission, external webhook). Skip validation for internal, already-typed flows: re-validating typed data is noise, not safety.

| Source                         | Validate? | Why                                 |
| ------------------------------ | --------- | ----------------------------------- |
| Form submission                | Yes       | User input is untrusted             |
| External webhook               | Yes       | External data is untrusted          |
| Internal hook-to-hook          | No        | Already typed by TypeScript         |
| Admin action with typed params | Light     | `.parse()` the critical fields only |

```ts
// Schema at module scope (reusable, testable). Lives in src/lib/schemas/ or co-located with the hook.
const createResourceSchema = z.object({
  title: z.string().min(1).max(200),
  price: z.number().min(0),
  seller_id: z.string().uuid(),
});

mutationFn: async (input: unknown) => {           // `unknown` only when input is from a form/external
  const validated = createResourceSchema.parse(input);
  const { data, error } = await supabase.rpc("create_resource", validated);
  if (error) throw toAppError(error);
  return data;
},
```

- Reuse base schemas with `.extend()` / `.pick()` / `.omit()`.
- Validate what matters (IDs, amounts, required strings); let the DB enforce uniqueness/FKs. Zod handles shape, not business rules.
- Pareto: validate the 20% of inputs that prevent 80% of data corruption.

---

## Optimistic updates (reversible, low-risk only)

Use optimistic UI only for reversible operations. Never for creates, multi-step mutations, or financial operations.

| Operation                                     | Optimistic? | Why                                       |
| --------------------------------------------- | ----------- | ----------------------------------------- |
| Remove from cart, toggle active, reorder list | Yes         | Reversible, instant rollback              |
| Create resource                               | No          | Multi-step, file uploads, no undo         |
| Process payment, update price                 | No          | Financial/business-critical, irreversible |

```ts
onMutate: async (itemId) => {
  await queryClient.cancelQueries({ queryKey: cartKeys.all(userId) }); // 1. cancel in-flight
  const previous = queryClient.getQueryData(cartKeys.all(userId));     // 2. snapshot for rollback
  queryClient.setQueryData(cartKeys.all(userId), (old) =>             // 3. optimistic update
    old?.filter((i) => i.id !== itemId));
  return { previous };
},
onError: (_e, _id, ctx) => ctx?.previous &&                            // 4. rollback + toast
  queryClient.setQueryData(cartKeys.all(userId), ctx.previous),
onSettled: () => queryClient.invalidateQueries({ queryKey: cartKeys.all(userId) }), // 5. re-sync
```

- Always: cancel in-flight first, snapshot before update, invalidate in `onSettled` (re-sync regardless of outcome).
- For add operations use a temp id (`temp-` + index) and an `_optimistic` flag; replace with the server row in `onSuccess`.
- Never leave the UI optimistic without a timeout: if `onSettled` does not fire within 10s, force invalidation. On rollback, toast "Action failed, reverted" with the reason.

---

## ReactQueryDevtools production gating

Devtools add ~200KB to the production bundle if imported unconditionally. Gate by `NODE_ENV` so the import tree-shakes out of production builds.

```tsx
import dynamic from "next/dynamic";

const ReactQueryDevtools =
  process.env.NODE_ENV === "development"
    ? dynamic(() => import("@tanstack/react-query-devtools").then((m) => m.ReactQueryDevtools))
    : () => null;
```

The `NODE_ENV` check enables dead-code elimination at build time; `dynamic()` keeps the import client-side and dev-only. Without it, the devtools bundle ships to production users.

---

## Adding a new entity (checklist)

1. `packages/hooks/src/queries/{entity}.ts`, factory: raw+DTO types, `to{Entity}(raw, client)` mapper, `{entity}QueryOptions(client, params?)` with `queryOptions(...)`.
2. `packages/hooks/src/use-{entity}.ts`, thin hook: `useRealtimeChannel(...)` + `useQuery({entity}QueryOptions(createClient(), params))`.
3. Export both from `packages/hooks/src/index.ts`.
4. For Hybrid pages: add `search-params.ts` SSoT; prefetch with the same factory.
5. For mutations: `packages/hooks/src/use-update-{entity}.ts` (or `apps/web/lib/hooks/` if it depends on Next.js or web-only code).

---

## Violation severity

| Violation                                                            | Severity                                           |
| -------------------------------------------------------------------- | -------------------------------------------------- |
| Factory carries `"use client"`                                       | critical                                           |
| Factory imports `next/headers` or cookie-bound client                | critical                                           |
| RSC casts raw RPC response as DTO without mapper                     | critical                                           |
| Hybrid page reads different params than client (no shared nuqs SSoT) | should-fix                                         |
| `initialData` instead of `HydrationBoundary`                         | should-fix                                         |
| Param defaults outside the factory                                   | should-fix                                         |
| Mutable-data hook missing `useRealtimeChannel`                       | critical (⚠️ also enforced by realtime-by-default) |

---

## Skip / authorized bypass

RSC-only (no factory): marketing/static pages, one-shot Server Action reads, test fixtures. Any other bypass of a canonical hook needs the owner's approval, recorded as a count for that file in `eslint-suppressions.json` (`testing-tooling.md` § Lint and size limits). A comment alone does not authorize it. No lint rule detects a raw query, so review checks this.

---

## Cross-links

- Realtime channel setup (how `useRealtimeChannel` works): `supabase-rpc-rls.md`
- RPC envelope shape (`{data, total, ...}`): `supabase-rpc-rls.md`
- Pagination UI (`DataTablePagination`, `CursorPagination`): `frontend-ui.md`
- Backend layer choice (RPC vs Edge vs Route Handler): `backend-layers.md`
