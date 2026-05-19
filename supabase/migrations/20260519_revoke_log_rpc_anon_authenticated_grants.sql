-- =============================================================================
-- Migration: Revoke anon/authenticated grants on internal logging RPCs
-- Date:      2026-05-19
-- =============================================================================
--
-- WHY:
--   The squashed baseline migration grants EXECUTE on four internal logging
--   RPCs (log_audit_event, log_email, log_event, log_integration_event) to
--   both `anon` and `authenticated`. These functions are service-role-only:
--   they exist to be called from Edge Functions, database triggers, and other
--   trusted backend contexts, never directly from a browser or mobile client.
--
--   A runtime guard (`assert_internal_role()`) inside each function body
--   already blocks non-service-role callers via SECURITY DEFINER + role check,
--   so this migration is a defense-in-depth correction of the grant contract,
--   not a fix for an active exploit. The intent is to make the GRANT layer
--   match the runtime layer: least-privilege as stated, not least-privilege
--   only when you read the function body.
--
--   Net effect: `service_role` retains EXECUTE (untouched). `anon` and
--   `authenticated` lose the misleading grant they could not actually use
--   anyway (they would have hit `assert_internal_role()` and failed).
--
-- SAFETY:
--   Low-risk. No frontend client (web or mobile) calls these RPCs directly
--   (verified: all callers are Edge Functions and triggers running under
--   service_role). REVOKE on a grant the runtime already rejects cannot
--   break working callers.
-- =============================================================================

REVOKE ALL ON FUNCTION "public"."log_audit_event"(
  "p_user_id" "uuid",
  "p_action" "text",
  "p_entity_type" "text",
  "p_entity_id" "text",
  "p_before_data" "jsonb",
  "p_after_data" "jsonb",
  "p_ip_address" "text"
) FROM "anon", "authenticated";

REVOKE ALL ON FUNCTION "public"."log_email"(
  "p_to_email" "text",
  "p_subject" "text",
  "p_template" "text",
  "p_provider_id" "text",
  "p_status" "text",
  "p_error_message" "text",
  "p_metadata" "jsonb"
) FROM "anon", "authenticated";

REVOKE ALL ON FUNCTION "public"."log_event"(
  "p_level" "text",
  "p_source" "text",
  "p_message" "text",
  "p_context" "jsonb"
) FROM "anon", "authenticated";

REVOKE ALL ON FUNCTION "public"."log_integration_event"(
  "p_service" "text",
  "p_direction" "text",
  "p_status_code" integer,
  "p_request_summary" "text",
  "p_response_summary" "text",
  "p_duration_ms" integer
) FROM "anon", "authenticated";

-- =============================================================================
-- ROLLBACK: To restore the original grants (only if a future caller legitimately
-- needs anon/authenticated access, which would itself be a red flag worth
-- reviewing before applying):
--
-- GRANT ALL ON FUNCTION "public"."log_audit_event"(
--   "p_user_id" "uuid",
--   "p_action" "text",
--   "p_entity_type" "text",
--   "p_entity_id" "text",
--   "p_before_data" "jsonb",
--   "p_after_data" "jsonb",
--   "p_ip_address" "text"
-- ) TO "anon", "authenticated";
--
-- GRANT ALL ON FUNCTION "public"."log_email"(
--   "p_to_email" "text",
--   "p_subject" "text",
--   "p_template" "text",
--   "p_provider_id" "text",
--   "p_status" "text",
--   "p_error_message" "text",
--   "p_metadata" "jsonb"
-- ) TO "anon", "authenticated";
--
-- GRANT ALL ON FUNCTION "public"."log_event"(
--   "p_level" "text",
--   "p_source" "text",
--   "p_message" "text",
--   "p_context" "jsonb"
-- ) TO "anon", "authenticated";
--
-- GRANT ALL ON FUNCTION "public"."log_integration_event"(
--   "p_service" "text",
--   "p_direction" "text",
--   "p_status_code" integer,
--   "p_request_summary" "text",
--   "p_response_summary" "text",
--   "p_duration_ms" integer
-- ) TO "anon", "authenticated";
-- =============================================================================
