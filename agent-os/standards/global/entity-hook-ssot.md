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

- **Mutation hooks** that have no mobile equivalent yet (e.g., `useAdminUpdateProfile` in `apps/web/lib/hooks/`) — moving them to `packages/hooks` adds overhead without value until mobile needs them. The canonical pattern for web-only mutations is a file in `apps/web/lib/hooks/use-{entity}.ts` that re-exports the canonical READ hook from `@pareto/hooks` alongside the web-only mutation. This split (reads in packages, mutations in web) is intentional per ADR-0088.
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

1. Create `packages/hooks/src/use-{entity}.ts` following the pattern in `use-profile.ts`:
   - `useQuery` wrapping `supabase.rpc("get_{entity}")`
   - DTO mapper function (raw → typed)
   - `getPublicStorageUrl(...)` for any storage paths
   - `useRealtimeChannel` or inline channel for realtime (per `supabase/realtime-by-default` standard)
2. Export from `packages/hooks/src/index.ts`
3. Add row to the canonical hooks table above
4. For mutations, create `packages/hooks/src/use-update-{entity}.ts` (or `apps/web/lib/hooks/` if web-only)

## Cross-references

- Realtime subscription: `agent-os/standards/supabase/realtime-by-default.md`
- RPC-first access: `agent-os/standards/global/backend-layer-selection.md`
- Storage URL cache-bust: `packages/db/src/storage.ts::getPublicStorageUrl`
- Canonical realtime pattern: `packages/hooks/src/use-realtime-profile.ts`
