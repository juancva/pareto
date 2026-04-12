---
TITLE: Account Deactivation
AI_CONTEXT: load when working on deactivation, account management, or is_active field
DEPENDENCIES:
  - supabase/migrations/20260329014925_admin_rpcs.sql
  - supabase/migrations/20260329021412_pg17_bypass_trigger_fix.sql
  - components/account/danger-zone.tsx
  - lib/auth/guards.ts
TECH: [supabase, nextjs]
---

# Account Deactivation

## What the boilerplate implements

The boilerplate provides **self-service deactivation only**: a user can deactivate their own account. This is intentionally minimal. Each fork must decide what deactivation means in their product context.

### What IS implemented

- `deactivate_my_account()` RPC — sets `profiles.is_active = false`, `deactivated_at`, `deactivated_by`
- `deactivate_user(uuid)` / `reactivate_user(uuid)` — admin-only RPCs
- `requireActiveUser()` guard — blocks deactivated users at the Server Component layer
- `?reason=deactivated` — redirects to login with an informational message
- UI: DangerZone component in Account > Security tab

### What is NOT implemented (fork decisions)

**1. Visibility of deactivated users to others**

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

**2. Content and references**

Deactivation does NOT cascade to:

- Posts, comments, messages authored by the user
- Organization memberships (`organization_members` table)
- Audit log entries (`audit_logs`)
- Any other tables with `user_id` foreign keys

Each fork decides: soft-hide content, anonymize, or leave visible.

**3. Notifications and emails**

No notification is sent on deactivation. Forks may want to:

- Send a confirmation email to the user
- Notify org admins
- Trigger offboarding workflows

**4. Login page UX**

When `requireActiveUser()` redirects to `/login?reason=deactivated`, the login form is replaced with a dedicated "account deactivated" state screen (no form, no magic link option). The blocking reasons and messages are defined in `lib/auth/login-reasons.ts`. The support email comes from `app_settings` (key: `support_email`, `is_public = true`) via server component prop. Forks may want to customize the message or add additional blocking reasons.

**5. Delete vs. deactivate**

Deactivation is reversible (admin can call `reactivate_user(uuid)`). For GDPR "right to be forgotten", you need a separate **delete** flow that anonymizes or removes PII. The `profiles.deleted_at` field exists for soft delete but the delete RPC and cascade logic are not implemented.

## Security considerations

### JWT window after deactivation

After `deactivate_my_account()` runs, the user's Supabase JWT remains valid until it expires (up to 1 hour by default). During this window, `proxy.ts` would still consider the session valid (it calls `getClaims()`, which is JWT-only and does not verify DB state).

**This is mitigated by `requireActiveUser()`**, which is called in `(app)/layout.tsx` and verifies `is_active = true` in the database on every request. All protected routes go through this layout.

**Fork requirement:** Any fork that adds new route groups under `(app)` MUST ensure those layouts call `requireActiveUser()`, not bare `requireAuth()`. Using `requireAuth()` only checks JWT validity, not `is_active`, leaving deactivated users able to access routes for up to 1 hour.

## Reactivation (admin only)

Via SQL (local dev):

```sql
DO $$ BEGIN
  PERFORM set_config('app.bypass_trigger', 'true', true);
  UPDATE public.profiles
  SET is_active = true, deactivated_at = NULL, deactivated_by = NULL
  WHERE email = 'user@example.com';
END $$;
```

Via app: admins call `reactivate_user(uuid)` from the admin users panel (when implemented).

## DB infrastructure reference

| Artifact                                        | Location                                     | Notes                                |
| ----------------------------------------------- | -------------------------------------------- | ------------------------------------ |
| `is_active`, `deactivated_at`, `deactivated_by` | `profiles` table                             | Set by RPCs, protected by trigger    |
| `deactivate_my_account()`                       | `20260329014925_admin_rpcs.sql`              | Self-service, SECURITY DEFINER       |
| `deactivate_user(uuid)`                         | same                                         | Admin-only, blocks last active admin |
| `reactivate_user(uuid)`                         | same                                         | Admin-only                           |
| `protect_profile_fields` trigger                | `20260329021412_pg17_bypass_trigger_fix.sql` | Bypass via `app.bypass_trigger` GUC  |
| `requireActiveUser()`                           | `lib/auth/guards.ts`                         | Server Component enforcement         |
