# ADR-0131: Remove the in-app notifications + push delivery feature

**Status:** Accepted
**Date:** 2026-06-10
**Cross-ref:** `agent-os/standards/global/change-burden-of-proof.md`, `docs/product/roadmap-ideas.md` (Notifications row, `removed`), ADR-0079 (realtime hooks), `agent-os/standards/global/staff-grade-pareto.md`

---

## Context

The template shipped a complete notification rail across every layer:

- **DB:** `notifications` + `push_tokens` tables, RLS, realtime publication membership, 9 RPCs
  (`get_my_notifications`, `get_unread_notification_count`, `mark_notification_read`,
  `mark_all_notifications_read`, `bulk_insert_notifications`, `create_notification`,
  `register_push_token`, `get_push_tokens_for_users`, `delete_stale_push_tokens`).
- **Backend:** `send-push` Edge Function (Expo Push API batching, stale-token cleanup).
- **Client:** 5 hooks + query factories/keys in `packages/hooks`, `NotificationBell` +
  `NotificationList` (web), bell + inbox screen + push registration (mobile),
  server utility `createNotification()`.

The rail was producer-less: **no product flow ever created a notification.** The producer half
(domain events like "order shipped") is inherently fork-specific, so every fork inherited a
permanently empty bell in the header: dead UI that looks unfinished and invites the question
"what is this for?" from the template owner himself. Carrying the rail also taxed every future
change (tests, security allow-lists, RLS audits, typegen, docs) for a feature with zero usage.

Under the change burden-of-proof standard, keeping the rail needed a signal; the observed signal
pointed the other way (confusion + maintenance surface, no consumption).

## Decision

Remove the in-app notifications + push delivery feature **wholesale**: code, DB objects, tests,
and documentation. Migration `20260610042022_remove_notifications_feature.sql` drops the 9 RPCs
and both tables.

**Explicitly NOT removed:** the notification FLAGS feature: `email_welcome_enabled` in
`app_settings`, `get_notification_flags` / `update_notification_flag`, `useNotificationFlags`,
the admin settings "Notifications" tab, and `lib/notifications/flag-keys.ts`. That subsystem
gates transactional EMAILS and shares only the word "notifications" with the removed inbox.

## Consequences

- Header right cluster reverts to user menu only; mobile dashboard loses the notifications stat
  card and quick action; mobile tab layout loses push registration + deep-link handling.
- `expo-notifications` and `expo-device` dependencies removed from `apps/mobile`.
- Forks that need notifications rebuild from their own domain events. The dev-history record
  (git history before this ADR) documents the full reference implementation; the rebuild order
  is migration -> typegen -> hook -> bell UI -> producer calls at each domain seam.
- A future re-introduction MUST ship with at least one real producer (e.g. a welcome
  notification at signup) so the feature demonstrates itself; a producer-less rail is the
  failure mode this ADR removes.
