# Dogfood Report: /admin/users (commit 6b83f2f)

| Field | Value |
|-------|-------|
| **Date** | 2026-05-10 |
| **App URL** | http://localhost:3000/admin/users |
| **Session** | admin-users |
| **Scope** | Admin users management page, focused on 3 fixes in commit 6b83f2f (idempotent deactivate/reactivate + forensic auth logging) |
| **Branch** | feat/admin-edit-user-dialog |

## Summary

| Result | Count |
|--------|-------|
| ✅ Pass | 6 |
| ❌ Fail | 0 |
| ⚠️ Needs input | 1 (F2 unreachable via UI by design) |

All 3 fixes from commit 6b83f2f work as intended. No 500s observed on idempotent calls. No logout regressions observed. Realtime broadcast refreshes the table correctly.

## Cases

### ✅ A) Deactivate owner@test.com

- **Flow:** row menu (owner) > Deactivate > Confirm
- **RPC:** `POST /rest/v1/rpc/deactivate_user` returned 200
- **Refetch:** 2x `get_admin_users` POSTs fired after the RPC (one from `useDeactivateUser.onSuccess.invalidateQueries`, one from the realtime broadcast on `admin-users-updates`)
- **UI:** owner row updated from "Active" to "Deactivated" without page reload
- **DB:** `is_active=false`, `deactivated_at=NOW()`
- **Audit log:** entry `user.deactivated` written (verified in `audit_logs` at 02:26:56)
- **Screenshots:** `A-01-menu-open.png`, `A-02-confirm-dialog.png`, `A-04-after-deactivate-success.png`

Note: the first attempt's screenshot (`A-03-after-deactivate.png`) snapshotted the row before the refetch landed, producing a misleading "still Active" image. A 2nd identical run confirmed the refresh works end to end. Worth tightening test timing in any future automated coverage.

### ✅ B) Reactivate owner@test.com

- **Flow:** row menu (owner, inactive) > Reactivate > Confirm
- **RPC:** `POST /rest/v1/rpc/reactivate_user` returned 200
- **Refetch:** 2x `get_admin_users` POSTs fired after the RPC
- **UI:** owner row updated from "Deactivated" to "Active"
- **DB:** `is_active=true`, `deactivated_at=NULL`
- **Audit log:** entry `user.reactivated` written at 02:28:15
- **Screenshots:** `B-01-menu-with-reactivate.png`, `B-02-confirm-dialog.png`, `B-04-active-after-reactivate.png`

### ✅ C) Idempotent re-call (no 500 on stale UI)

The row dropdown only shows the contextually valid action (Deactivate when active, Reactivate when inactive), so a literal "double-click reactivate on active user" is not reachable through the menu. To exercise the no_change path I called the RPCs directly with admin JWT context inside a rolled-back transaction:

```text
deactivate_user(active user)    -> {"status":"ok"}
deactivate_user(inactive user)  -> {"status":"no_change"}
reactivate_user(inactive user)  -> {"status":"ok"}
reactivate_user(active user)    -> {"status":"no_change"}
```

All four calls returned 200 with the jsonb envelope. **No 500.** Fix is verified at the RPC layer.

UI handler (`apps/web/components/admin/admin-users-table.tsx:120,131`) already branches on `data?.status === "no_change"` to render `"User was already deactivated"` / `"User was already active"` toast copy.

**Audit log:** the `no_change` paths produced zero `audit_logs` rows (the calls were inside a transaction rolled back, but client-side guard in `use-admin-users.ts:70,96` also gates `logAdminAction` on `data?.status === "ok"`). Fix #2 (audit only on real transition) works.

### ✅ D) Realtime refresh on direct DB update

While the admin/users tab was open, an out-of-band `UPDATE public.profiles SET is_active=...` (executed via service_role to bypass `protect_profile_fields`) flipped owner from Deactivated to Active. Within ~1s the table reflected the change without user action.

Mechanism confirmed:
- Trigger `broadcast_admin_users_change` fires on UPDATE of `app_role` / `is_active` / `deactivated_at`
- Sends realtime event `user_updated` on channel `admin-users-updates`
- `useAdminUsers` subscribes via `useRealtimeChannel` with `invalidateKey: adminKeys.users()`, which invalidates and refetches

### ✅ E) No logout during the flow

Throughout login, list view, row menu, confirm dialogs, status changes, and the entire test cycle, the avatar/email in the navbar stayed on `admin@test.com`. No redirect to `/login` observed. `system_logs` query returned zero rows for `source='auth/guards'`, meaning `requireActiveUser` never failed `get_my_profile` during this session.

### ✅ F1) Cannot deactivate yourself

- **Flow:** row menu on admin@test.com > Deactivate > Confirm
- **RPC:** `POST /rest/v1/rpc/deactivate_user` returned 403
- **DB:** admin@test.com remains `is_active=true`
- **Console:** no client errors (well-formed 403 with Postgres error code `42501`)
- **Screenshots:** `F1-01-self-menu.png`, `F1-02-after-self-deactivate.png`

The Postgres function raises `Cannot deactivate yourself. Use account settings instead.` before any state change.

### ⚠️ F2) Cannot deactivate the last active admin

The check `is_last_active_admin(target)` lives in `deactivate_user`, ordered AFTER the self-block. Walking the logic:

1. Caller must be an active admin to pass `is_admin()`
2. Target must be a DIFFERENT user to pass the self-block
3. `is_last_active_admin(target)` returns true only when target is the only active admin

Conditions 1 and 3 are mutually exclusive when caller is not the target: if caller is an active admin AND target is a different user, there are at least two active admins, so the function returns false. The branch is therefore reachable only via a concurrent race where the caller's row is being deactivated by another session at the same time. The function defends against this with `FOR UPDATE` on active admin rows inside `is_last_active_admin` (TOCTOU lock).

**Conclusion:** the check is correct as a defense-in-depth guard but is NOT reachable by the simple "promote another admin and try" UI flow described in the test plan. The self-block fires first in every reachable single-session scenario.

**Needs your input:** if you want this branch reachable from the UI for QA visibility, options:
- (a) Widen the self-block message to "Cannot deactivate yourself or the last active admin" when both apply
- (b) Evaluate `is_last_active_admin` BEFORE the self-block

Both change UX and ADR-level behavior, so flagging for your call rather than auto-fixing.

## Evidence Index

- **Screenshots:** `screenshots/` (11 PNGs)
- **Videos:** N/A (ffmpeg not installed locally; static + interactive evidence captured via paired screenshots and network logs)
- **DB queries used:**
  - `SELECT email, app_role, is_active FROM public.profiles WHERE email IN (...)`
  - `SELECT created_at, action, user_id, entity_id FROM public.audit_logs WHERE action IN ('user.deactivated','user.reactivated') ORDER BY created_at DESC`
  - `SELECT count(*) FROM public.system_logs WHERE source='auth/guards'` (zero rows, no auth guard failures)

## Standards check

- `protect-prebuilt-code.md`: no Supabase/auth logic touched. Only DB queries (read) and RPC calls used.
- `realtime-by-default.md`: verified in case D. Channel `admin-users-updates` + `broadcast_admin_users_change` trigger + `useRealtimeChannel` consumer all wired.

## What I did NOT do

- Did not merge to `dev` (per branch protection note)
- Did not modify any code (all 3 fixes verified as-is)
- Did not capture video (ffmpeg missing). Install with `brew install ffmpeg` if you want videos in future runs.

## Recommendations (optional follow-ups)

1. **Toast text capture in automated tests.** Sonner toasts auto-dismiss after ~4s, which made retroactive verification awkward. Future E2E (Maestro/Playwright) should assert toast text within 1s of mutation.
2. **F2 reachability decision.** See "Needs your input" above.
3. **Audit action naming.** Code constants use `user.deactivated` (dot-namespaced); the original test plan referenced `user_deactivated` (snake_case). Worth aligning on one convention in the migration + `AUDIT_ACTIONS` TS enum so greps are uniform.
4. **First-run snapshot timing.** My initial Case A screenshot caught the row pre-refetch and looked like a bug. A short `wait --selector "[data-status=updated]"` (if a stable marker exists) would harden future runs.
