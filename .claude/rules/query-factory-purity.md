---
description: "queryOptions factories must normalize param defaults INSIDE the factory (page, pageSize, ...). Defaults in the page desync server vs client queryKey: wasted prefetch + skeleton flash."
paths:
  - "packages/hooks/src/queries/**"
standards:
  - global/data-fetching-strategy
---

# Query Factory Purity

`packages/hooks/src/queries/<entity>.ts` factories are imported by BOTH Server Components (prefetch)
and the browser hook. For hydration to be a no-op, both callers MUST build the identical `queryKey`.
Full HOW: the `project-standards` skill (`data-fetching`).

## Defaults live INSIDE the factory (MUST)

Param defaults (`page`, `pageSize`, `search`, sort, filters) MUST be applied inside the factory before
the `queryKey` is built, not in the page/hook caller.

```ts
// ✅ inside the factory
export function xQueryOptions(client: ParetoClient, params?: XParams) {
  const filters = { page: params?.page ?? 1, pageSize: params?.pageSize ?? 10, /* ... */ };
  return queryOptions({ queryKey: xKeys.list(filters), /* ... */ });
}
```

If defaults live in the page instead, the Server Component prefetch and the client `useQuery` produce
different `queryKey`s: the prefetch is wasted, the cache slot misses, and the user sees a skeleton flash
followed by a refetch.

## Flag (should-fix)

```
[query-factory: should-fix] {file} builds queryKey from raw params without normalizing defaults inside the factory.
Server prefetch and client useQuery will build different queryKeys → wasted prefetch + skeleton flash.
Move all param defaults (?? fallbacks) inside the factory, before queryKey is built.
```

## Skip when

- The factory genuinely takes no defaultable params (queryKey is a constant).
- Defaults are already applied inside the factory (this is the correct pattern).

## Related (do not duplicate here)

- `next/headers` / cookie-bound client / `"use client"` bans in `packages/**` are enforced by
  `.claude/rules/monorepo-import-guard.md`. This rule covers ONLY default placement / queryKey parity.
