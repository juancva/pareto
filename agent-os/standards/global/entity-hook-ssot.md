# Entity-Hook SSoT

**MANDATORY.** Every domain entity has ONE canonical hook in `packages/hooks/src/`. All client code that reads that entity MUST go through the hook. No exceptions without an authorized-skip comment.

## Why

Multiple consumers accessing the same entity through different paths (raw RPC, inline Supabase call, stale props) cause silent drift: when one path changes (a field added, a URL schema updated, a cache-bust added), the other paths break silently at runtime. The canonical hook is the single boundary where all transformations live.

This is the React Query + Supabase equivalent of Convex's reactive query model: discipline replaces native reactivity.

## What the canonical hook owns

For each domain entity, the canonical hook is the sole owner of:

1. **Query + RPC call** — one `supabase.rpc(...)` call per entity, wrapped in `useQuery`
2. **DTO mapping** — raw snake_case DB response → typed TypeScript object
3. **URL derivation** — storage paths → public URLs with cache-bust via `getPublicStorageUrl(client, bucket, path, updated_at)`
4. **Realtime subscription** — via `useRealtimeProfile`, `useRealtimeChannel`, or inline `supabase.channel(...)` per the Realtime-by-Default standard
5. **Cache invalidation** — `queryClient.invalidateQueries` in mutation hooks after writes

## Implementation: factory module + thin hook

The hook's ownership is implemented as a **two-file split** so the same logic feeds both the browser hook and any Server Component prefetch:

- `packages/hooks/src/queries/<entity>.ts` (NO `"use client"`): raw + DTO types, `mapper(raw, client)`, and `xQueryOptions(client, params?)`. The client is passed in as an argument (`ParetoClient`), never imported.
- `packages/hooks/src/use-<entity>.ts` (`"use client"`): the thin hook = `useRealtimeChannel(...)` + `useQuery(xQueryOptions(createClient(), params))`.

This is the mechanism; the full HOW/WHERE decision tree lives in `global/data-fetching-strategy`.

### The "use client" wall (MANDATORY)

The factory module (`queries/<entity>.ts`) MUST NOT carry `"use client"` and MUST NOT import `next/headers` or a cookie-bound server client. A Server Component imports it for prefetch; a `"use client"` directive there breaks that import. `"use client"` belongs only on the thin hook file.

### No raw DTO casts (MANDATORY)

A Server Component (or any caller) that needs the DTO shape MUST import the `mapper` from the factory module. NEVER cast the raw RPC response straight to the DTO type:

```ts
// BAD: raw snake_case cast to camelCase DTO — fields are silently undefined
const users = rawRows as AdminUser[];

// GOOD: import and apply the canonical mapper
const users = rawRows.map((r) => toAdminUser(r, client));
```

A raw `as <Entity>` cast in an RSC is the exact snake_case/camelCase drift this standard exists to prevent: it compiles, then renders blank fields at runtime.

### Seeding initial data: HydrationBoundary, not initialData

When a Server Component pre-loads an entity for first paint, seed it via `prefetchQuery(xQueryOptions(serverClient, params))` + `dehydrate` + `HydrationBoundary`. Do NOT thread an `initialData` prop down the tree: that re-scatters the raw payload and risks shape drift. See `global/data-fetching-strategy` (HydrationBoundary over initialData).

## Current canonical hooks (READ-path)

| Entity | Hook | Location |
|--------|------|----------|
| Profile (own user) | `useProfile()` | `packages/hooks/src/use-profile.ts` |
| Admin user list | `useAdminUsers()` | `packages/hooks/src/use-admin-users.ts` |
| Admin audit logs | `useAdminAuditLogs()` | `packages/hooks/src/use-admin-audit-logs.ts` |
| Notifications | `useNotifications()` | `packages/hooks/src/use-notifications.ts` |
| App settings | `useAppSettings()` | `packages/hooks/src/use-app-settings.ts` |
| Legal pages | `useLegalPages()` | `packages/hooks/src/use-legal-pages.ts` |
| Notification flags | `useNotificationFlags()` | `packages/hooks/src/use-notification-flags.ts` |

When a new entity is added, create `packages/hooks/src/use-{entity}.ts` following the pattern in `use-profile.ts` and add it to this table.

## Scope: READ-path only

The rule enforces the READ-path (queries that feed UI). It does NOT apply to:

- **Mutation hooks** that have no mobile equivalent yet (e.g., `useAdminUpdateProfile` in `apps/web/lib/hooks/`) — moving them to `packages/hooks` adds overhead without value until mobile needs them
- **Fire-and-forget RPCs** that produce no UI state (heartbeat `touch_*`, analytics `track_*`, log `log_*`)
- **Server Components (RSC)** — these can call `supabase.rpc(...)` directly because they don't use React Query; however, if they transform the raw response to a DTO shape, they MUST import the mapper from the canonical package (do not duplicate the mapping logic)
- **Server Actions and auth guards** — cookie-bound server clients have no client equivalent; these are exempt
- **Anon-safe helpers** (`lib/settings/get-public-app-settings.ts`) — these run without a QueryClient and cannot use the hook
- **RSC prefetch for SEO/initial data** — acceptable with justified comment

## Enforcement

### At write time (edit-time rule)

Rule: `.claude/rules/entity-hook-ssot.md`

When code under `apps/web/**` or `apps/mobile/**` calls `supabase.rpc("get_<entity>")` or `supabase.from("<entity_table>")` for a listed entity WITHOUT importing the canonical hook, the rule fires:

```
[entity-hook-ssot: should-fix] {file}:{line} bypasses canonical hook `{useX}`.
Use `{useX}()` from `@pareto/hooks` instead.
Server-side exception: add authorized-skip comment if intentional.
```

### At review time (/code-review)

Code reviewers check for bypasses as item 16 in the review checklist.

### Authorized skip

When a server-side bypass is legitimate (RSC prefetch, auth guard, anon helper), add:

```ts
// entity-hook-ssot: bypass — {reason} — authorized by {name} on {YYYY-MM-DD}
```

This silences both the edit-time rule and the review check.

## Adding a new entity

1. Create `packages/hooks/src/queries/{entity}.ts` (NO `"use client"`) following `queries/legal.ts` or `queries/admin-users.ts`:
   - raw + DTO types
   - `to{Entity}(raw, client)` mapper, using `getPublicStorageUrl(...)` for any storage paths
   - `{entity}QueryOptions(client, params?)` built with `queryOptions({ queryKey, staleTime, queryFn })`; param defaults INSIDE the factory
2. Create `packages/hooks/src/use-{entity}.ts` (`"use client"`) as a thin hook: `useRealtimeChannel(...)` (per `supabase/realtime-by-default`) + `return useQuery({entity}QueryOptions(createClient(), params))`
3. Export both from `packages/hooks/src/index.ts` (factory first, then hook)
4. Add row to the canonical hooks table above
5. If the entity is shown on a Hybrid page, prefetch with the SAME factory + a shared nuqs param SSoT (see `global/data-fetching-strategy`)
6. For mutations, create `packages/hooks/src/use-update-{entity}.ts` (or `apps/web/lib/hooks/` if web-only)

## Cross-references

- Fetch strategy (HOW/WHERE, factory split, prefetch): `agent-os/standards/global/data-fetching-strategy.md`
- Realtime subscription: `agent-os/standards/supabase/realtime-by-default.md`
- RPC-first access: `agent-os/standards/global/backend-layer-selection.md`
- Storage URL cache-bust: `packages/db/src/storage.ts::getPublicStorageUrl`
- Canonical realtime pattern: `packages/hooks/src/use-realtime-profile.ts`
