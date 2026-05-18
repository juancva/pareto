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
--     anon/authenticated + REVOKE from PUBLIC. Pattern mirrors bulk_insert_notifications
--     and log_event.
--   - C2: also adds event_name + payload size caps (mirrors log_event:1862-1896).
--   - S1: two SELECT policies on realtime.messages restoring "Admin realtime topics"
--     (4 admin topics) and "Profile topic owner only" (per-user topics).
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

COMMENT ON FUNCTION "public"."create_notification"(
  "p_user_id" "uuid", "p_title" "text", "p_body" "text",
  "p_type" "text", "p_metadata" "jsonb", "p_created_by" "uuid"
) IS 'Creates a notification for a user. service_role only via assert_internal_role + REVOKE from anon/authenticated. Standard: supabase/security-definer-trigger-bypass.';

REVOKE EXECUTE ON FUNCTION "public"."create_notification"(
  "p_user_id" "uuid", "p_title" "text", "p_body" "text",
  "p_type" "text", "p_metadata" "jsonb", "p_created_by" "uuid"
) FROM PUBLIC, anon, authenticated;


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

  IF p_event_name IS NULL OR length(p_event_name) = 0 OR length(p_event_name) > 200 THEN
    RAISE EXCEPTION 'p_event_name must be 1..200 chars'
      USING ERRCODE = '22023';
  END IF;

  IF p_properties IS NOT NULL AND pg_column_size(p_properties) > 65536 THEN
    RAISE EXCEPTION 'p_properties exceeds 64KB cap'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.analytics_events (user_id, event_name, properties, session_id)
  VALUES (p_user_id, p_event_name, p_properties, p_session_id);
END;
$$;

COMMENT ON FUNCTION "public"."log_analytics_event"(
  "p_user_id" "uuid", "p_event_name" "text", "p_properties" "jsonb", "p_session_id" "text"
) IS 'Inserts an analytics event. service_role only via assert_internal_role + REVOKE from anon/authenticated. Caps event_name at 200 chars and properties at 64KB. Standard: supabase/security-definer-trigger-bypass.';

REVOKE EXECUTE ON FUNCTION "public"."log_analytics_event"(
  "p_user_id" "uuid", "p_event_name" "text", "p_properties" "jsonb", "p_session_id" "text"
) FROM PUBLIC, anon, authenticated;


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
-- Without these policies, default-deny means authenticated users get zero
-- events on these topics (silent UX break).

-- Admin-scoped topics: only admin users can subscribe.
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
  AND public.is_admin()
);

-- Profile per-user topic: only the topic owner (the user whose UUID is in the topic).
CREATE POLICY "Profile topic owner only"
ON "realtime"."messages"
FOR SELECT
TO authenticated
USING (
  realtime.topic() = 'user:' || (SELECT auth.uid())::text || ':profile'
);
