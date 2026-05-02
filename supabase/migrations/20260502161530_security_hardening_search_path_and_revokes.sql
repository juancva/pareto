-- Wave 3D: SECURITY DEFINER hardening (Postgres).
--
-- Two fixes bundled in one migration because both are pure ALTER/REVOKE
-- statements with no schema impact (idempotent, fast, no data backfill).
--
-- 1) search_path placement. Every SECURITY DEFINER function MUST declare
--    search_path with pg_temp FIRST so a public function/table cannot be
--    shadowed by a temp object the attacker created. The 2026-04-12 sweep
--    fixed the bulk of them; nine functions still listed pg_temp last (or
--    not at all), making them theoretically hijackable. ALTER FUNCTION ...
--    SET search_path is enough; no DROP+CREATE needed.
--
-- 2) auto_create_profile EXECUTE revoke. The trigger function attached to
--    auth.users runs as SECURITY DEFINER and inserts into profiles +
--    organizations. It must only run from the AFTER INSERT trigger, never
--    from a direct caller. anon was already revoked in 20260412211135;
--    PUBLIC and authenticated still had EXECUTE, allowing any logged-in
--    user to invoke the trigger function and create rogue rows.
--
-- Standards: supabase/security-definer-trigger-bypass, database/migration-safety.

BEGIN;

-- ===== 1) search_path: pg_temp must come first =====

ALTER FUNCTION public.bulk_insert_notifications(jsonb)
  SET search_path = pg_temp, pg_catalog, public;

ALTER FUNCTION public.delete_stale_push_tokens(jsonb)
  SET search_path = pg_temp, pg_catalog, public;

ALTER FUNCTION public.get_my_notifications(integer, integer)
  SET search_path = pg_temp, pg_catalog, public;

ALTER FUNCTION public.get_push_tokens_for_users(uuid[])
  SET search_path = pg_temp, pg_catalog, public;

ALTER FUNCTION public.get_unread_notification_count()
  SET search_path = pg_temp, pg_catalog, public;

ALTER FUNCTION public.mark_all_notifications_read()
  SET search_path = pg_temp, pg_catalog, public;

ALTER FUNCTION public.mark_notification_read(bigint)
  SET search_path = pg_temp, pg_catalog, public;

ALTER FUNCTION public.register_push_token(text, text, text)
  SET search_path = pg_temp, pg_catalog, public;

-- get_alert_email currently sets only 'public', no pg_temp at all.
ALTER FUNCTION public.get_alert_email()
  SET search_path = pg_temp, pg_catalog, public;

-- ===== 2) auto_create_profile: only the AFTER INSERT trigger may invoke =====

REVOKE EXECUTE ON FUNCTION public.auto_create_profile() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.auto_create_profile() FROM anon;
REVOKE EXECUTE ON FUNCTION public.auto_create_profile() FROM authenticated;

-- service_role and postgres retain EXECUTE (needed by the trigger).
GRANT EXECUTE ON FUNCTION public.auto_create_profile() TO service_role;

COMMIT;
