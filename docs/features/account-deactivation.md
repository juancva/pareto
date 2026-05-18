---
TITLE: Account Deactivation (fork-time reference)
AI_CONTEXT: load when working on admin-driven deactivation (admin RPCs still ship), or when a fork needs to reintroduce self-service deactivation (UI + RPC dropped 2026-05-08 via migration `20260508130000_drop_deactivate_my_account.sql`). Documents fork decisions and prior implementation contract.
DEPENDENCIES:
  - supabase/migrations/20260505135208_squashed_baseline.sql
  - lib/auth/guards.ts
TECH: [supabase, nextjs]
STATUS: removed
---

# Account Deactivation (fork-time reference)

> **Removed from boilerplate on 2026-05-08 (migration `20260508130000_drop_deactivate_my_account.sql`).** The `DangerZone` UI component and the `deactivate_my_account()` RPC were dropped via migration `20260508130000_drop_deactivate_my_account.sql`. Admin-only `deactivate_user(uuid)` / `reactivate_user(uuid)` RPCs still exist for emergency operator use. This document remains as a reference for forks that want to reintroduce self-service deactivation: it captures the fork-time decisions (RLS visibility, content cascading, GDPR delete vs deactivate) that any reintroduction must answer.

## What the boilerplate implements (current)

The boilerplate provides **admin-driven deactivation only**: an admin can deactivate or reactivate other users from the admin panel. Self-service deactivation (a user deactivating their own account from a `Danger zone` UI) is intentionally NOT included; it is a fork decision (support workflows, retention policy, audit requirements, GDPR scope all vary by product).

- `deactivate_user(uuid)` / `reactivate_user(uuid)` admin-only RPCs (`SECURITY DEFINER`, last-active-admin guard; kept for emergency operator use)
- `requireActiveUser()` guard (`apps/web/lib/auth/guards.ts`) blocks deactivated users at the Server Component layer
- `?reason=deactivated` redirect-to-login screen with a dedicated blocking state (no form, no magic link); messages live in `apps/web/lib/auth/login-reasons.ts`
- `is_active`, `deactivated_at`, `deactivated_by` columns on `profiles` (protected by `protect_profile_fields()` trigger; bypassed via `app.bypass_trigger` GUC, ADR-0034)
- Audit actions `USER_DEACTIVATED` and `USER_REACTIVATED` (`apps/web/lib/audit/types.ts`) emitted by the admin RPCs

## What was removed (reintroduce as fork-time decision)

- `deactivate_my_account()` self-service RPC
- `DangerZone` UI in Account > Security tab

### What is NOT implemented (fork decisions)

**1. Self-service deactivation**

There is no UI that lets a user deactivate their own account. Forks that need it should:

- Restore a `Danger zone` Card in `apps/web/components/account/account-tabs.tsx` (Security tab)
- Add a `deactivate_my_account()` RPC mirroring `deactivate_user()` but acting on `auth.uid()`, with the same last-active-admin guard
- Confirm via dialog (typed confirmation), sign out, and redirect to `/login?reason=deactivated`
- Decide whether deactivation is reversible self-service (probably not), reversible admin-only, or hard delete after a grace window

**2. Visibility of deactivated users to others**

Current RLS on `profiles` does NOT filter by `is_active`. Teammates and org members can still query deactivated profiles. Each fork must decide:

- Should deactivated users be hidden from org member lists?
- Should their posts/comments/content still appear?
- Should they appear as "Deactivated user" (anonymized) or be fully hidden?

**RLS pattern to add if hiding from org members:**

```sql
-- Add to profiles_select policy:
AND (
  id = auth.uid()                          -- own profile always visible
  OR (
    organization_id = get_my_organization_id()
    AND is_active = true                   -- only active members visible to org
    AND deleted_at IS NULL
  )
)
```

**3. Content and references**

Deactivation does NOT cascade to:

- Posts, comments, messages authored by the user
- Organization memberships (`organization_members` table)
- Audit log entries (`audit_logs`)
- Any other tables with `user_id` foreign keys

Each fork decides: soft-hide content, anonymize, or leave visible.

**4. Notifications and emails**

No notification is sent on deactivation. Forks may want to:

- Send a confirmation email to the user
- Notify org admins
- Trigger offboarding workflows

**5. Delete vs deactivate**

Deactivation is reversible (admin can call `reactivate_user(uuid)`). For GDPR "right to be forgotten" you need a separate **delete** flow that anonymizes or removes PII. The `profiles.deleted_at` field exists for soft delete but the delete RPC and cascade logic are not implemented.

## Security considerations

### JWT window after deactivation

After `deactivate_user()` runs, the target user's Supabase JWT remains valid until it expires (up to 1 hour by default). During this window, `proxy.ts` would still consider the session valid (it calls `getClaims()`, which is JWT-only and does not verify DB state).

**This is mitigated by `requireActiveUser()`**, which is called in `(app)/layout.tsx` and verifies `is_active = true` in the database on every request. All protected routes go through this layout.

**Fork requirement:** Any fork that adds new route groups under `(app)` MUST ensure those layouts call `requireActiveUser()`, not bare `requireAuth()`. Using `requireAuth()` only checks JWT validity, not `is_active`, leaving deactivated users able to access routes for up to 1 hour.

## Reactivation (admin only)

Via the admin users panel: admins call `reactivate_user(uuid)` from the row action menu.

Via SQL (local dev fallback):

```sql
DO $$ BEGIN
  PERFORM set_config('app.bypass_trigger', 'true', true);
  UPDATE public.profiles
  SET is_active = true, deactivated_at = NULL, deactivated_by = NULL
  WHERE email = 'user@example.com';
END $$;
```

## DB infrastructure reference

| Artifact                                        | Location                                     | Notes                                |
| ----------------------------------------------- | -------------------------------------------- | ------------------------------------ |
| `is_active`, `deactivated_at`, `deactivated_by` | `profiles` table                             | Set by RPCs, protected by trigger    |
| `deactivate_user(uuid)`                         | `20260505135208_squashed_baseline.sql`       | Admin-only, blocks last active admin |
| `reactivate_user(uuid)`                         | same                                         | Admin-only                           |
| `protect_profile_fields` trigger                | `20260505135208_squashed_baseline.sql`       | Bypass via `app.bypass_trigger` GUC  |
| `requireActiveUser()`                           | `apps/web/lib/auth/guards.ts`                | Server Component enforcement         |

## History

Earlier revisions of this doc described a `deactivate_my_account()` self-service RPC and a `DangerZone` UI. Both were removed on 2026-05-08 as part of the "trim template to fork-ready core" effort (see CHANGELOG `[Unreleased]` Removed). ADR-0034 (custom GUC trigger bypass) and ADR-0072 (revoke anon grants) remain valid for the surviving admin RPCs.
