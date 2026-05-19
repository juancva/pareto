---
paths:
  - "apps/web/**"
  - "apps/mobile/**"
standards:
  - global/entity-hook-ssot
---

# Entity-Hook SSoT (Edit-Time Enforcement)

**Policy:** Client code that reads a domain entity MUST use the canonical hook from `@pareto/hooks`. Raw `supabase.rpc()` or `supabase.from()` calls for listed entities are a bypass.

Standard (SSoT): `agent-os/standards/global/entity-hook-ssot.md`

## Trigger

Flag when ALL of these are true:

1. Editing a `.ts` or `.tsx` file under `apps/web/**` or `apps/mobile/**` (NOT `packages/**`, tests, migrations, or server-side files)
2. The file contains `supabase.rpc("get_` or `supabase.from("` targeting a listed entity
3. The file does NOT import the canonical hook for that entity from `@pareto/hooks`
4. No authorized-skip comment is present above the query

## READ-path entities (trigger on these)

| RPC or table | Canonical hook |
|---|---|
| `get_my_profile` / `profiles` (own user) | `useProfile` |
| `get_admin_users` / `profiles` (admin list) | `useAdminUsers` |
| `get_admin_audit_logs` / `audit_logs` | `useAdminAuditLogs` |
| `get_notification_flags` / `app_settings` | `useNotificationFlags` |
| `get_app_settings` / `app_settings` | `useAppSettings` |
| `get_legal_pages` / `legal_pages` | `useLegalPages` |

## Do NOT flag (exempt patterns)

- File has NO `"use client"` directive AND exports an `async` function named `page`, `layout`, or similar RSC convention (Server Component)
- File is in `lib/auth/`, `lib/storage/`, `middleware.ts`, `proxy.ts` (auth + storage layer)
- File is a `"use server"` module (Server Actions)
- Query is a mutation: RPC name contains `update_`, `delete_`, `create_`, `deactivate_`, `reactivate_`, `change_`, `reset_`
- Query is fire-and-forget: RPC name contains `touch_`, `track_`, `log_`, `record_`
- An authorized-skip comment is present: `// entity-hook-ssot: bypass —`
- File already imports the canonical hook AND the raw call is for a different purpose (seeding, testing)

## Flag format

```
[entity-hook-ssot: should-fix] {file}:{line} bypasses canonical hook `{useX}`.
Use `{useX}()` from `@pareto/hooks` instead. All DTO mapping, URL derivation,
and realtime subscriptions are handled by the hook.

Server-side exception allowed with:
// entity-hook-ssot: bypass — {reason} — authorized by {name} on {YYYY-MM-DD}
```

## Reference

Standard: `agent-os/standards/global/entity-hook-ssot.md`
