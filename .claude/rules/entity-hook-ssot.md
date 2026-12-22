---
paths:
  - "apps/web/**"
---

# Entity-Hook SSoT (Edit-Time Enforcement)

**Policy:** Client code that reads a domain entity MUST use the canonical hook from `@repo/hooks`. Raw `supabase.rpc()` or `supabase.from()` calls for listed entities are a bypass.

Standard (SSoT): `PROJECT_STANDARDS.md` (`data-fetching`)

## Trigger

Flag when ALL of these are true:

1. Editing a `.ts` or `.tsx` file under `apps/web/**` (NOT `packages/**`, tests, migrations, or server-side files)
2. The file contains `supabase.rpc("get_` or `supabase.from("` targeting a listed entity
3. The file does NOT import the canonical hook for that entity from `@repo/hooks`
4. The file has no approved `local/no-comments` count in `eslint-suppressions.json` for this bypass

## READ-path entities (trigger on these)

| RPC or table                                | Canonical hook         |
| ------------------------------------------- | ---------------------- |
| `get_my_profile` / `profiles` (own user)    | `useProfile`           |
| `get_admin_users` / `profiles` (admin list) | `useAdminUsers`        |
| `get_admin_audit_logs` / `audit_logs`       | `useAdminAuditLogs`    |
| `get_notification_flags` / `app_settings`   | `useNotificationFlags` |
| `get_app_settings` / `app_settings`         | `useAppSettings`       |
| `get_legal_pages` / `legal_pages`           | `useLegalPages`        |

## Do NOT flag (exempt patterns)

- File has NO `"use client"` directive AND exports an `async` function named `page`, `layout`, or similar RSC convention (Server Component)
- File is in `lib/auth/`, `lib/storage/`, `middleware.ts`, `proxy.ts` (auth + storage layer)
- File is a `"use server"` module (Server Actions)
- Query is a mutation: RPC name contains `update_`, `delete_`, `create_`, `deactivate_`, `reactivate_`, `change_`, `reset_`
- Query is fire-and-forget: RPC name contains `touch_`, `track_`, `log_`, `record_`
- The owner approved the bypass: the file has a `local/no-comments` count in `eslint-suppressions.json` for the sentence above the query that names the constraint. A comment without that count authorizes nothing
- File already imports the canonical hook AND the raw call is for a different purpose (seeding, testing)
- Live Query seeding code (`setQueryData`/`prefetchQuery` + `dehydrate` in a layout or a seed helper like `lib/auth/profile-cache.ts`): it populates the SAME cache slot the canonical hook reads; exempt per `.claude/rules/realtime-rsc-boundary.md`

## Flag format

```
[entity-hook-ssot: should-fix] {file}:{line} bypasses canonical hook `{useX}`.
Use `{useX}()` from `@repo/hooks` instead. All DTO mapping, URL derivation,
and realtime subscriptions are handled by the hook.

If a constraint outside our code forces the raw call, stop and ask the owner to approve
an entry in `eslint-suppressions.json`. A comment alone does not authorize it.
```

## Trigger B: raw DTO cast in a Server Component (should-fix)

Server Components are exempt from Trigger A (they can call `supabase.rpc` for prefetch), but they MUST NOT cast a raw RPC response straight to a DTO type. The snake_case raw shape is not the camelCase DTO; the cast compiles and renders blank fields at runtime.

Flag when ALL of these are true:

1. Editing a `.ts`/`.tsx` file under `apps/web/**` with NO `"use client"` directive (a Server Component / server module)
2. The diff contains a cast `as {Entity}` or `as {Entity}[]` where `{Entity}` is a DTO exported from `@repo/hooks` (`AdminUser`, `AuditLogEntry`, `LegalPage`, `Profile`, etc.)
3. The file does NOT import the canonical mapper (`to{Entity}`) or call `{entity}QueryOptions(...)` from `@repo/hooks`

```
[entity-hook-ssot: should-fix] {file}:{line} casts a raw RPC row to `{Entity}` without the canonical mapper.
The raw shape is snake_case; the DTO is camelCase. This compiles, then renders undefined fields.
Use `to{Entity}(raw, client)` from `@repo/hooks`, or prefetch via `{entity}QueryOptions(serverClient, params)`
+ HydrationBoundary so the mapped shape is seeded into the cache the client hook reads.
```

## Note: the "use client" wall

Factory modules (`packages/hooks/src/queries/<entity>.ts`) MUST NOT carry `"use client"` and MUST NOT import `next/headers` or a cookie-bound server client. If you add `"use client"` there, Server Component prefetch breaks. `"use client"` belongs only on the thin `use-<entity>.ts` hook. (This rule's `paths:` is `apps/**`, so it does not fire inside `packages/`; review checks it.)

## Reference

Standard: `PROJECT_STANDARDS.md` (`data-fetching`)
