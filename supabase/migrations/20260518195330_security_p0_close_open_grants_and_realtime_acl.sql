-- Migration: Close 2 P0 security holes + 1 should-fix in the squashed baseline.
--
-- Findings (security review, 2026-05-18, see docs/qa/2026-05-18-pre-manual-test-gate.md):
--
-- C1 (P0): public.create_notification was SECURITY DEFINER with GRANT ALL to anon
--   and authenticated. No role gate inside the body. Any anonymous visitor could
--   inject phishing notifications attributed to any user. Bypassed notifications RLS.
--
-- C2 (P0): public.log_analytics_event was SECURITY DEFINER with GRANT ALL to anon
--   and authenticated. No role gate, no event_name allowlist, no payload size cap.
--   Any anonymous visitor could poison analytics, attribute fake events to real
--   users, and DoS storage with unbounded jsonb writes.
--
-- S1 (P1): Five broadcast triggers call realtime.send(..., private => true) but
--   the squashed baseline contained zero SELECT policies on realtime.messages.
--   private=true requires a matching SELECT policy to authorize subscribers.
--   Without policies, the most likely runtime outcome is default-deny: realtime
--   subscriptions silently receive zero events (looks like a UX bug, not a
--   security issue, but degrades the product).
--
-- Patterns applied:
--   - C1 + C2: assert_internal_role(p_allow_direct => true) + REVOKE from
--     anon/authenticated + REVOKE from PUBLIC. p_allow_direct => true is correct
--     here (matches log_event); seeds and migrations may need to write events.
--     bulk_insert_notifications uses strict mode because it has zero seed callers.
--   - C2: event_name cap 200 chars (identifier, not free text; tighter than
--     log_event:p_message 4096 because that is a log line, this is an event slug).
--     Payload cap 64KB matches log_event:p_context exactly.
--   - S1: two SELECT policies on realtime.messages restoring "Admin realtime topics"
--     (4 admin topics gated by is_admin) and "Profile topic owner only" (per-user
--     topic gated by auth.uid()). Both policies are TO authenticated only: no
--     server-side subscribers expected; Edge Functions read source tables directly.
--
-- Rollback:
--   - DROP POLICY "Admin realtime topics" ON realtime.messages;
--   - DROP POLICY "Profile topic owner only" ON realtime.messages;
--   - Re-apply the original create_notification / log_analytics_event bodies
--     from 20260518185121_squashed_baseline.sql (without the assert_internal_role
--     gate or the REVOKE block) to restore the open grants. The previous (broken)
--     state is recoverable; no data loss.
--
-- Standards:
--   - supabase/security-definer-trigger-bypass
--   - supabase/realtime-broadcast-hardening (two-layer authorization)
--   - database/function-security
--   - global/security-first (RLS INSERT/UPDATE parity, never trust frontend)


-- =========================================================================
-- C1: create_notification — add role gate + REVOKE
-- =========================================================================

CREATE OR REPLACE FUNCTION "public"."create_notification"(
  "p_user_id" "uuid",
  "p_title" "text",
  "p_body" "text" DEFAULT NULL::"text",
  "p_type" "text" DEFAULT 'info'::"text",
  "p_metadata" "jsonb" DEFAULT '{}'::"jsonb",
  "p_created_by" "uuid" DEFAULT NULL::"uuid"
) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_temp', 'pg_catalog', 'public'
    AS $$
BEGIN
  -- Defense-in-depth role gate. Mirrors bulk_insert_notifications pattern.
  -- p_allow_direct => true so seeds and direct psql migrations still work.
  PERFORM public.assert_internal_role(p_allow_direct => true);

  INSERT INTO public.notifications (user_id, title, body, type, metadata, created_by, updated_by)
  VALUES (p_user_id, p_title, p_body, p_type, p_metadata, p_created_by, p_created_by);
END;
$$;

ALTER FUNCTION "public"."create_notification"(
  "p_user_id" "uuid", "p_title" "text", "p_body" "text",
  "p_type" "text", "p_metadata" "jsonb", "p_created_by" "uuid"
) OWNER TO "postgres";

COMMENT ON FUNCTION "public"."create_notification"(
  "p_user_id" "uuid", "p_title" "text", "p_body" "text",
  "p_type" "text", "p_metadata" "jsonb", "p_created_by" "uuid"
) IS 'Creates a notification for a user. service_role only via assert_internal_role + REVOKE from anon/authenticated. p_allow_direct => true so seeds can backfill. Standard: supabase/security-definer-trigger-bypass.';

REVOKE EXECUTE ON FUNCTION "public"."create_notification"(
  "p_user_id" "uuid", "p_title" "text", "p_body" "text",
  "p_type" "text", "p_metadata" "jsonb", "p_created_by" "uuid"
) FROM PUBLIC, anon, authenticated;

-- Explicit re-affirm service_role (CREATE OR REPLACE preserves grants, but this
-- survives future baseline squashes that may forget the grant line).
GRANT EXECUTE ON FUNCTION "public"."create_notification"(
  "p_user_id" "uuid", "p_title" "text", "p_body" "text",
  "p_type" "text", "p_metadata" "jsonb", "p_created_by" "uuid"
) TO "service_role";


-- =========================================================================
-- C2: log_analytics_event — add role gate + input validation + REVOKE
-- =========================================================================

CREATE OR REPLACE FUNCTION "public"."log_analytics_event"(
  "p_user_id" "uuid" DEFAULT NULL::"uuid",
  "p_event_name" "text" DEFAULT NULL::"text",
  "p_properties" "jsonb" DEFAULT NULL::"jsonb",
  "p_session_id" "text" DEFAULT NULL::"text"
) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_temp', 'pg_catalog', 'public'
    AS $$
BEGIN
  -- Defense-in-depth role gate. Mirrors log_event pattern. p_allow_direct => true
  -- so seeds work; runtime callers must be service_role (Edge Functions).
  PERFORM public.assert_internal_role(p_allow_direct => true);

  IF p_event_name IS NULL OR length(p_event_name) > 200 THEN
    RAISE EXCEPTION 'p_event_name must be 1..200 chars (NULL rejected)'
      USING ERRCODE = '22023';
  END IF;

  -- 64KB payload cap matches log_event:p_context exactly. Without it, an
  -- attacker (if grants ever regress) can spam 1MB rows.
  IF p_properties IS NOT NULL AND pg_column_size(p_properties) > 65536 THEN
    RAISE EXCEPTION 'p_properties exceeds 64KB cap'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.analytics_events (user_id, event_name, properties, session_id)
  VALUES (p_user_id, p_event_name, p_properties, p_session_id);
END;
$$;

ALTER FUNCTION "public"."log_analytics_event"(
  "p_user_id" "uuid", "p_event_name" "text", "p_properties" "jsonb", "p_session_id" "text"
) OWNER TO "postgres";

COMMENT ON FUNCTION "public"."log_analytics_event"(
  "p_user_id" "uuid", "p_event_name" "text", "p_properties" "jsonb", "p_session_id" "text"
) IS 'Inserts an analytics event. service_role only via assert_internal_role + REVOKE from anon/authenticated. Caps event_name at 200 chars (identifier, not free text) and properties at 64KB (matches log_event). Standard: supabase/security-definer-trigger-bypass.';

REVOKE EXECUTE ON FUNCTION "public"."log_analytics_event"(
  "p_user_id" "uuid", "p_event_name" "text", "p_properties" "jsonb", "p_session_id" "text"
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION "public"."log_analytics_event"(
  "p_user_id" "uuid", "p_event_name" "text", "p_properties" "jsonb", "p_session_id" "text"
) TO "service_role";


-- =========================================================================
-- S1: realtime.messages SELECT policies for private broadcasts
-- =========================================================================
--
-- Five broadcast triggers fire with private=true:
--   - broadcast_admin_users_change       -> topic 'admin-users-updates'
--   - broadcast_app_settings_change      -> topic 'app-settings-updates'
--   - broadcast_audit_log_insert         -> topic 'admin-audit-logs-updates'
--   - broadcast_legal_pages_change       -> topic 'legal-pages-updates'
--   - broadcast_profile_change           -> topic 'user:<uuid>:profile'
--
-- DROP POLICY IF EXISTS guards make this migration idempotent (CREATE POLICY
-- itself is not). Local `supabase db reset` re-runs every migration; without
-- the DROP guards, the second reset fails with 42710.

-- Admin-scoped topics: only admin users can subscribe.
-- All 4 admin topics share the is_admin() gate; if any topic later needs
-- different gating (e.g., editors not just admins), split this into one
-- policy per topic.
-- is_admin() wrapped in (SELECT ...) for init-plan caching (Supabase RLS perf
-- pattern, matches baseline policies at lines 3771, 3782, etc.).
DROP POLICY IF EXISTS "Admin realtime topics" ON "realtime"."messages";
CREATE POLICY "Admin realtime topics"
ON "realtime"."messages"
FOR SELECT
TO authenticated
USING (
  realtime.topic() IN (
    'admin-users-updates',
    'app-settings-updates',
    'admin-audit-logs-updates',
    'legal-pages-updates'
  )
  AND (SELECT public.is_admin())
);

-- Profile per-user topic: only the topic owner (the user whose UUID is in the
-- topic). Topic format invariant: 'user:<lowercase-uuid>:profile'. The trigger
-- broadcast_profile_change builds it via NEW.id concat (implicit uuid::text)
-- which produces the canonical lowercase form.
DROP POLICY IF EXISTS "Profile topic owner only" ON "realtime"."messages";
CREATE POLICY "Profile topic owner only"
ON "realtime"."messages"
FOR SELECT
TO authenticated
USING (
  realtime.topic() = 'user:' || (SELECT auth.uid())::text || ':profile'
);
