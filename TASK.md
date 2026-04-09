# Wave 3 — Phase 6: Push Notifications

> **Pre-verified contracts (do not rediscover):**
> - `packages/hooks/src/use-notifications.ts` ALREADY EXISTS. It calls RPC **`get_my_notifications`** (NOT `get_user_notifications`) with arg `p_page`, PAGE_SIZE=20. Row shape expected by mapper: `{ id, title, body, type, is_read, read_at, metadata, created_at }`. Envelope expected: whatever wraps into `{ notifications: Notification[], totalCount, totalPages }` on the client. Phase 6A migration MUST match this contract verbatim. Read the hook before writing the RPC.
> - Realtime subscription already wired on `public.notifications` filtered by `user_id=eq.{uid}`. Ensure RLS allows the authenticated user to SELECT own rows so realtime delivers.
> - **Mobile infra from Phase 3 already in place (verify, do not rebuild):** `@blueprint/db` resolves to `packages/db/src/client.native.ts` with expo-secure-store; auth-context provider wired in `apps/mobile/src/app/_layout.tsx`; `EXPO_PUBLIC_SUPABASE_*` env vars in `apps/mobile/.env.local`; `app.json` scheme configured; `eas.json` has `development` profile. If any is missing, STOP and flag before coding.
> - **Merge order: worktree A (auth) merges to dev FIRST, then this worktree. Phase 8B/C runs after both.** Expect an additive `apps/mobile/package.json` conflict when rebasing on dev post-A-merge; resolve by keeping both dep sets. Worktree safety: `agent-os/standards/global/worktree-safety.md`.
> - Project `CLAUDE.md` auto-loads in this worktree and already covers: monorepo structure, 5 Supabase client variants, mobile env prefix, runtime decision matrix, quality gates. Read it, do not duplicate.

**Branch:** `feat/wave3-phase6-push`
**Agent:** `builder` (delegate mobile portion to `mobile-builder`, migration to `migrator`)
**Runtime target:** Dev Client (push requires native APNs/FCM registration)
**SDK baseline:** Expo SDK 55.0.12
**Review tier:** heavy (migration + RLS + edge function)
**Plan:** `~/.claude/plans/binary-snacking-eich.md` — read "Worktree B — Phase 6" before coding.

## First actions

/agent-os:inject-standards

## Skills to use

- `native-data-fetching`, `building-native-ui`, `react-native-best-practices`, `expo-dev-client`
- Standards: `supabase/rls-insert-update-parity`, `supabase/response-envelope`, `supabase/audit-log-rpc`, `supabase/client-selection`, `database/migration-safety`, `global/logging-observability`

## Tasks

### 6A — Backend

Single migration `supabase/migrations/<ts>_push_notifications.sql`:

- **`push_tokens`:** `id uuid pk default gen_random_uuid()`, `user_id uuid not null references auth.users on delete cascade`, `token text not null`, `platform text not null check (platform in ('ios','android'))`, `device_id text`, `last_seen_at timestamptz default now()`, `created_at`, `updated_at`, `unique(user_id, token)`.
- **`notification_type` enum:** `info, success, warning, error, system`.
- **`notifications`:** `id bigint generated always as identity pk`, `user_id uuid not null references auth.users on delete cascade`, `title text not null`, `body text`, `type notification_type not null default 'info'`, `is_read boolean not null default false`, `read_at timestamptz`, `metadata jsonb not null default '{}'`, `created_at timestamptz not null default now()`.
- **Indexes:** `push_tokens(user_id)`, `push_tokens(token)`, `notifications(user_id, is_read)`, `notifications(user_id, created_at desc)`.
- **Trigger:** `touch_updated_at` on `push_tokens`.
- **RLS (INSERT/UPDATE parity mandatory):**
  - `push_tokens`: owner SELECT/INSERT/UPDATE/DELETE own (`user_id = auth.uid()` in USING + WITH CHECK). service_role full.
  - `notifications`: owner SELECT own, owner UPDATE own (toggle `is_read` only), NO DELETE, INSERT restricted to service_role.
- **RPCs (all `{ data, error }` envelope):**
  - `register_push_token(p_token, p_platform, p_device_id)` — upsert on `(user_id, token)`.
  - `get_user_notifications(p_page, p_page_size)` — flat snake_case envelope: `{ data, total, page, page_size, total_pages, unread_count }`. Must match `@blueprint/hooks#useNotifications` contract.
  - `mark_notification_read(p_notification_id)` — owner-bound.
  - `mark_all_notifications_read()` — owner bulk.

Edge Function `supabase/functions/send-push/index.ts`:

- Service-role client. Payload `{ user_ids: uuid[], title, body?, type? }`.
- **Insert `notifications` rows FIRST** (audit trail survives send failures), then read `push_tokens`, batch to Expo Push API (max 100 tokens/request).
- Handle `DeviceNotRegistered` → delete stale token.
- `logError` on failure; `logAudit('push_notification_sent', { recipient_count, notification_ids })` on success.
- Never trust caller `user_id`; re-derive tokens server-side.

### 6B — Mobile wiring

Install: `cd apps/mobile && npx expo install expo-notifications expo-device`.

- `apps/mobile/src/lib/notifications/register.ts` — request permissions (iOS+Android), fetch Expo push token, call `register_push_token` on login + `AppState` resume. Errors via `reportError`.
- `apps/mobile/src/components/notification-bell.tsx` — bell + unread badge via `useNotifications()` from `@blueprint/hooks`. Tap opens list; mark-as-read on tap.
- `apps/mobile/src/app/(app)/_layout.tsx` — wire `<NotificationBell />` into tab header (right side). ONLY the bell.
- `Notifications.setNotificationHandler` — foreground in-app toast.
- Deep-link handling for notification tap → typed `expo-router` route.

### 6C — Phase-close

- `/senior-commit` per task.
- Smoke checkpoint (must pass before complete):
  ```
  pnpm --filter @blueprint/mobile tsc
  supabase db reset
  supabase functions serve send-push
  ```
  Manual: register token on sim, invoke edge function, verify notification + `notifications` row.
- Update `docs/architecture/monorepo/migration-playbook.md` (Phase 6 section + findmyhome scope-mapping notes; flag collision if findmyhome already has notifications).
- Update `docs/database/supabase-foundation.md` (new tables, RPCs, RLS) — enforced by `supabase-foundation-sync` rule.
- Update `docs/product/app-snapshot.md` capabilities.
- Update `docs/product/template-capabilities.md` (push notifications: `push_tokens` + `notifications` tables, `register_push_token`/`get_my_notifications`/`mark_notification_read`/`mark_all_notifications_read` RPCs, `send-push` edge function, `NotificationBell` mobile component). Verify counts.
- Update root `README.md` "What You Get" section if push notifications cross a milestone (new mobile capability + backend integration).

## Files to read first

1. `~/.claude/plans/binary-snacking-eich.md` — Phase 6 section
2. `supabase/migrations/` — latest migration for SQL style
3. `supabase/functions/send-email/index.ts` — Edge Function reference
4. `supabase/functions/_shared/` — log-error, response helpers
5. `packages/hooks/src/use-notifications.ts` — the hook contract this migration must satisfy

## Key decisions already made

- Single migration for both tables
- `notifications` INSERT = service_role only
- RLS INSERT/UPDATE parity non-negotiable
- Insert `notifications` rows BEFORE Expo Push send
- Expo Push: max 100 tokens/request
- Dev Client runtime mandatory (push needs native registration)

## Constraints

- **DO NOT touch `packages/validators/**`** (worktree A owns)
- **DO NOT touch `apps/mobile/src/app/(auth)/**`** (worktree A)
- **DO NOT touch `apps/mobile/src/components/forms/**`** (worktree A)
- MAY touch `apps/mobile/src/app/(app)/_layout.tsx` (bell wiring only)
- MAY touch `apps/mobile/package.json` (additive deps only)
- One commit per task
- Flat snake_case envelopes on RPCs (standard: `supabase/response-envelope`)
- Never trust frontend for `user_id`
- All errors via `logError` / `reportError`

## Success criteria

1. `supabase db reset` applies migration cleanly
2. RLS blocks cross-user SELECT/UPDATE of `push_tokens` and `notifications`
3. `register_push_token` returns `{ data, error }` and upserts correctly
4. `get_user_notifications` returns the exact shape `useNotifications` expects
5. `send-push` creates `notifications` rows AND batches to Expo Push
6. `DeviceNotRegistered` deletes stale token
7. Mobile bell renders, shows unread badge, opens list, marks as read
8. `pnpm --filter @blueprint/mobile tsc` passes; smoke checkpoint green
9. Phase-close docs updated
