# Data fetching

Each entity has two files:

- **Factory**, `packages/hooks/src/queries/<entity>.ts`: names the read, its query key, its param defaults and the mapping of the reply. The server prefetch and the browser hook share it.
- **Hook**, `packages/hooks/src/use-<entity>.ts`: adds `"use client"` and the browser Supabase client, and nothing else.

Client code uses the hook. A Server Component that prefetches uses the factory. Lint (`local/live-reads`) rejects a read by another path.

## Which way to load

| Way                 | When                                                               | How                                                                           |
| ------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| Hybrid, the default | A list or page with filters, pages or live data                    | `prefetchQuery` and `HydrationBoundary` on the server, the hook in the client |
| Client only         | Data behind an interaction, such as a dialog or a tab not open yet | The hook, with no prefetch                                                    |
| Server only         | Public settings and legal pages                                    | `readForServerPage(client, name)`, with no React Query                        |

## Factory

Copy `packages/hooks/src/queries/admin-users.ts`. In short:

```ts
const FIRST_USERS = { page: 1, pageSize: 10 };

export function adminUsersQueryOptions(client: DbClient, params?: AdminUsersParams) {
  const filters = { ...FIRST_USERS, ...params };
  return liveQueryOptions(client, {
    read: "get_admin_users",
    args: { p_page: filters.page, p_page_size: filters.pageSize },
    queryKey: adminUsersKeys.list(filters),
    staleTime: CACHE_TIERS.FRESH,
    keepPrevious: true,
    toData: (reply) => toAdminUsers(parseReply(adminUserPageSchema, reply, "get_admin_users")),
  });
}
```

- `liveQueryOptions` accepts only the name of a read, and that name tells `LiveUpdates` which tables the query uses. That is all a query needs to stay live ([supabase-rpc-rls.md](supabase-rpc-rls.md) section 6).
- Every param default lives inside the factory: page, page size, search, sort and filters. With a default in the page or the hook, the server and the browser build different keys, the prefetch is wasted and the user sees a skeleton flash.
- The client comes in as a `DbClient` argument. A factory has no `"use client"`, no `next/headers` and no import of a client bound to cookies, or the server and the browser cannot share it.
- An RPC that returns `Json` goes through `parseReply(schema, data, "rpc_name")`, never through `as`. The schema lives in the factory and the row type is its `z.infer`. A bad reply becomes an `unexpected` error that names the fields, not their values. An RPC that returns a table already has generated types: do not parse it.
- The mapper turns snake_case into camelCase and a stored avatar path into its public URL with `getPublicStorageUrl()`, so no component builds a storage URL. A file in a private bucket stays a path, and its consumer asks for a signed URL when it needs one, because signed URLs expire inside the cache.
- `enabled: false` pauses a query and its updates. It reads again when it resumes.

Lint rejects a query call that changes what the factory returns, also with `select`. Derive a value for one consumer in its hook or component.

## Query keys

Keys live beside their factory, in `packages/hooks/src/queries/<entity>.ts`, as one object. Never write a key inline.

- The order is scope, resource and then the filters, as one object at the end.
- The key of an organization's data starts with `organizationKeys.one(organizationId)`: that prefix is what gets cleared when the person loses access.
- One `queryFn` for each key. Two that share a key overwrite each other's cache.

## Hybrid page

Copy `apps/web/app/(app)/admin/users/page.tsx`: it prefetches with the factory and wraps the table in `HydrationBoundary`. Do not pass rows as `initialData` or cast them in the page: the mapping of the factory is lost and a renamed field becomes `undefined` in silence.

**The page and the client component must read the same URL params**, or their keys differ and the prefetch is wasted. Put the nuqs parsers and a `toXParams(state)` mapper in `search-params.ts` next to the page, with no `"use client"`. The server reads it with `createLoader` and the client with `useQueryStates`. Both pass the result of `toXParams` to the factory.

## Cache freshness

Take `staleTime` from `CACHE_TIERS` (`packages/hooks/src/query-config.ts`), never a number.

| Data                             | Tier       |
| -------------------------------- | ---------- |
| Organizations and their people   | `REALTIME` |
| Admin lists                      | `FRESH`    |
| Search results, user data        | `STANDARD` |
| Settings, feature flags, lookups | `STABLE`   |

## Search hook

`SearchInput` (`apps/web/components/data-table/search-input.tsx`) waits 300 ms and sends nothing below 3 characters, which is what a trigram index needs. The factory sets `keepPrevious: true`, so the previous rows stay while the new ones load and the input does not lose focus.

## Server clients and the server cache

| Client                                              | Use                                                  |
| --------------------------------------------------- | ---------------------------------------------------- |
| `createClient()` of `@/lib/supabase/server`         | The signed-in person. It reads cookies               |
| `createAnonServerClient()` of `@/lib/supabase/anon` | Public data. Safe inside a cache                     |
| `createServiceClient()` of `@/lib/supabase/service` | Skips every policy. Only after your own access check |

Never read `cookies()`, `headers()`, `draftMode()` or the client bound to cookies inside `unstable_cache` or `"use cache"`. Next throws, but only when the page runs. Read public data there with the anonymous client. For the data of one person, remove the cache scope or use `cache()` of React, which lasts one request. You can also read the value outside and pass it in as an argument.

## Mutations

- The hook lives in `packages/hooks/src/`, or in `apps/web/lib/hooks/` when it needs Next.js or web-only code. A failed call throws `toAppError(error)`.
- Validate with Zod where untrusted data enters: a form or a webhook. Data that TypeScript already typed between our own functions is not validated again. The schema lives in `packages/validators`, so the form and the server share it. Zod checks the shape; the database checks uniqueness, references and business rules.
- After a creation, put in the cache only the row that the server confirmed.

**Optimistic updates** are only for what can be undone at once, such as a switch or the order of a list. Never for a creation, a mutation with several steps, or money. Copy `apps/web/lib/hooks/use-notification-flags.ts`: cancel the reads in flight, keep the previous value, write the new one, restore it on error, and invalidate in `onSettled`. Tell the user when it was undone.

## New entity

1. Keys and factory in `packages/hooks/src/queries/<entity>.ts`, hook in `use-<entity>.ts`.
2. Export both from `packages/hooks/src/index.ts`.
3. For a hybrid page, `search-params.ts` and the prefetch with the same factory.

## Exceptions

`readForServerPage` accepts only the reads in `packages/hooks/src/reads/server-read-names.ts`. Any other bypass needs the owner's approval: a caller that only decides access goes in `packages/hooks/src/reads/authorization-callers.ts`, and a read without live updates in `exceptions.ts` beside it. A comment cannot turn the lint rule off. It misses an unusual way to read, a live value copied into local state, and the result of a write shown as live data: review checks those.
