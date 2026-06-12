---
TITLE: Audit Logs
AI_CONTEXT: Load when adding a new auditable action, reviewing what audit coverage exists, or extending the admin audit log UI.
DEPENDENCIES:
  - ../../architecture/technical-inventory/db-functions.md
  - ../../decisions/0077-audit-log-placement-server-action-not-rpc.md
  - ../../decisions/0082-audit-trail-deferred-template-default.md
TECH:
  - supabase
  - nextjs
STATUS: shipped
---

# Audit Logs

Append-only record of meaningful state changes. Every entry captures who did what, on which entity, with before/after snapshots when relevant. Powers the admin UI at `/admin/audit-logs`, supports compliance and customer-support workflows.

## Architecture

- **Table:** `public.audit_logs` (created in baseline migration `20260519015130_squashed_baseline.sql`)
- **RPC writer:** `log_audit_event(p_user_id, p_action, p_entity_type, p_entity_id, p_before_data, p_after_data, p_ip_address)` (SECURITY DEFINER, service_role only)
- **App wrapper:** `logAudit()` in `apps/web/lib/logging/index.ts`
- **Admin wrapper:** `logAdminAction()` in `apps/web/lib/admin/server-actions.ts` (adds admin context)
- **SSoT constants:** `AUDIT_ACTIONS` + `ENTITY_TYPES` in `apps/web/lib/audit/types.ts`
- **Hook:** `useAdminAuditLogs()` in `packages/hooks/src/use-admin-audit-logs.ts` (cursor pagination + realtime)
- **UI:** `apps/web/app/(app)/admin/audit-logs/`
- **Realtime broadcast:** trigger `broadcast_audit_log_insert` after INSERT; admins receive live updates via private channel

## What is audited today

| Action | Disparo | Entity Type | Before/After snapshot |
|---|---|---|---|
| `login` | LoginForm sign-in success | `auth` | No |
| `signup` | SignUpForm submit success | `auth` | No |
| `logout` | `POST /api/auth/logout` | `auth` | No |
| `password_changed` | `ChangePasswordDialog` | `auth` | No |
| `password_reset_requested` | Forgot password flow | `auth` | No |
| `password_reset_completed` | Reset email link applied | `auth` | No |
| `email_change_requested` | Account email change | `auth` | No |
| `magic_link_request` | Magic link sent | `auth` | No |
| `profile.created` | DB trigger on signup | `user` | Yes |
| `user.profile_updated` | Self-service profile edit | `user` | Yes |
| `user.role_changed` | Admin changes user role | `user` | Yes (old/new role) |
| `user.deactivated` / `user.reactivated` | Admin deactivate/reactivate | `user` | Yes |
| `user.email_changed_by_admin` | Admin changes user email | `user` | Yes (old/new email) |
| `user.password_reset_email_sent_by_admin` | Admin triggers password reset email | `user` | No |
| `user.password_reset_link_generated_by_admin` | Admin copies password reset link | `user` | No |
| `setting.updated` | Admin edits app settings or legal pages | `setting` | Yes |

Read access: admins only (RLS policy `audit_logs_select_admin` gated on `is_admin()`). Writes go through the RPC (which is `service_role` only); never from the client.

## How to add a new auditable action

1. **Pick or add the action constant** in `apps/web/lib/audit/types.ts` under `AUDIT_ACTIONS`. Convention: existing auth events use bare snake_case (`login`, `password_changed`); user/admin lifecycle events use dotted form (`user.role_changed`, `setting.updated`). Stick with whichever family applies.
2. **Pick the entity type** from `ENTITY_TYPES` (`USER`, `SETTING`, `ORGANIZATION`, `AUTH`). If none fits, extend the enum (the DB column is plain `text`, no migration needed).
3. **Call from the right layer.** Per ADR-0077, audit calls live in Server Actions (or Route Handlers), not in DB triggers. Inside the success branch, fire and forget:
   ```ts
   void logAudit({
     userId: user.id,
     action: AUDIT_ACTIONS.YOUR_NEW_ACTION,
     entityType: ENTITY_TYPES.YOUR_ENTITY,
     entityId: someId,
     beforeData: { ...snapshot },
     afterData: { ...newState },
   });
   ```
4. **For admin actions**, use `logAdminAction()` instead (auto-fills the admin context and matches the helper used elsewhere in `lib/hooks/use-admin-users.ts`).
5. **For auth events** (login, signup, password changes), use `logAuthEvent()`. It resolves the user from the session cookie and validates the event name against `AUTH_EVENT_ACTIONS`.
6. **Verify in `/admin/audit-logs`** with a fresh seed reset and the action triggered manually. The row should appear in real time (Realtime broadcast).

## Retention

Not yet implemented. Recommended cadence when forks scale up:

- `audit_logs`: 3 years (compliance baseline).
- `system_logs`: 90 days (mirrors the comment on the table).
- `analytics_events`: 1 year (product analytics).

Implement via `pg_cron` job. Add it when row count crosses ~1M or compliance becomes a stated requirement; until then, keep it as `DEBT` in `docs/product/app-snapshot.md`.

## RLS

`audit_logs_select_admin` policy on SELECT TO authenticated uses `(SELECT public.is_admin())`. No INSERT/UPDATE/DELETE policy: writes go through `log_audit_event()` which is SECURITY DEFINER, so RLS does not block the RPC, and the function itself is `service_role` only (REVOKE FROM PUBLIC). End result: append-only, admin-read.

## Realtime

`broadcast_audit_log_insert` trigger publishes to a private Realtime channel scoped to admins. The hook `useAdminAuditLogs()` subscribes and invalidates the React Query cache on each broadcast. See `.claude/skills/project-standards/reference/supabase-rpc-rls.md` for channel auth.

## Related ADRs

- **0077** Audit Log Placement: Server Action, not RPC. Why audit calls live in Server Actions instead of DB triggers (orchestrates non-DB side effects too).
- **0082** Audit Trail Deferred Template Default. Why some flows audit post-state-change instead of pre.
- **0085** Consent Audit: Table vs Boolean. Why `user_consents` is a separate append-only table rather than a flag.

## Related standards

- `.claude/skills/project-standards/reference/database.md` (table architecture: 3 active tables + analytics secondary)
- `.claude/skills/project-standards/reference/supabase-rpc-rls.md` (RPC security pattern)
- `.claude/skills/project-standards/reference/observability-logging.md` (DB-first philosophy)
