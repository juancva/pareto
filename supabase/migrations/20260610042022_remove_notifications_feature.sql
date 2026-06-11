-- Remove the in-app notifications + push delivery feature (2026-06-10).
--
-- Rationale: the template shipped the full notification rail (inbox table,
-- unread count, realtime, Expo push pipeline) but no product flow ever
-- produced a notification; every fork saw a permanently empty bell. The
-- feature is architecturally isolated (nothing else reads notifications or
-- push_tokens), so it is removed wholesale.
--
-- NOT touched: notification FLAGS (email_welcome_enabled in app_settings,
-- get_notification_flags / update_notification_flag) -- that is the
-- transactional-email gating feature, unrelated to the in-app inbox.
--
-- Order: functions first (they reference the tables), then tables. DROP
-- TABLE cascades policies, indexes, triggers, FKs and removes the
-- notifications table from the supabase_realtime publication.

-- Inbox read/write RPCs (authenticated)
DROP FUNCTION IF EXISTS public.mark_all_notifications_read();
DROP FUNCTION IF EXISTS public.mark_notification_read(bigint);
DROP FUNCTION IF EXISTS public.get_my_notifications(integer, integer);
DROP FUNCTION IF EXISTS public.get_unread_notification_count();

-- Producer RPCs (service_role only, were called by send-push EF / server utils)
DROP FUNCTION IF EXISTS public.bulk_insert_notifications(jsonb);
DROP FUNCTION IF EXISTS public.create_notification(uuid, text, text, text, jsonb, uuid);

-- Push token RPCs (mobile registration + send-push EF)
DROP FUNCTION IF EXISTS public.register_push_token(text, text, text);
DROP FUNCTION IF EXISTS public.get_push_tokens_for_users(uuid[]);
DROP FUNCTION IF EXISTS public.delete_stale_push_tokens(jsonb);

-- Tables (cascade: RLS policies, indexes, triggers, FKs, publication rows)
DROP TABLE IF EXISTS public.notifications;
DROP TABLE IF EXISTS public.push_tokens;
