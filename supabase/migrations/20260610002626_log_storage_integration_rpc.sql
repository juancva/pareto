-- log_storage_integration: client-callable integration logging for storage ops
-- (P1 logging batch, task C2 -- roadmap "Event logging" row)
--
-- Why this RPC exists: integration_logs writes are service_role-only by design
-- (20260531011802_post_squash_security_hardening REVOKEd every log_* RPC from
-- anon/authenticated; lib/logging runs server-side with the service client).
-- Avatar uploads, however, happen CLIENT-side -- browser/RN talk to Supabase
-- Storage directly (packages/storage/src/avatar.ts, storage-rls-exception
-- standard) -- so there is no server hop from which logIntegration() could run.
--
-- This is a NARROW, attributed reopening of the integration_logs write path,
-- NOT a rollback of the hardening:
--   - No free-text params. p_operation is allowlisted; the other params are
--     bool/int. service/direction/summaries are composed server-side, so a
--     caller cannot inject content into the log (log-injection safe).
--   - Attributed: request_summary embeds auth.uid(); anonymous callers are
--     rejected (28000).
--   - Bounded: status_code outside [100,599] and duration_ms outside
--     [0,600000] are stored as NULL (logging never throws on bad telemetry).
--   - Abuse exposure is bounded: rows are admin-only SELECT, append-only, and
--     purged at 90 days (ADR-0122). An authenticated user determined to spam
--     could already generate storage traffic against their own avatar prefix.
--
-- Consumers: packages/storage/src/_internal/log-storage-operation.ts (shared
-- by avatar.ts web + avatar.native.ts RN, ADR-0080 two-adapters rule).

CREATE OR REPLACE FUNCTION "public"."log_storage_integration"(
  "p_operation" "text",
  "p_success" boolean,
  "p_status_code" integer DEFAULT NULL::integer,
  "p_duration_ms" integer DEFAULT NULL::integer
) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_uid uuid;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '28000';
  END IF;

  -- Allowlist: extend here when new client-side storage operations need
  -- integration logging (e.g. 'file_upload'). Never accept free text.
  IF p_operation IS NULL OR p_operation NOT IN ('avatar_upload') THEN
    RAISE EXCEPTION 'Invalid storage operation: %', coalesce(p_operation, '<null>')
      USING ERRCODE = '22023';
  END IF;

  IF p_success IS NULL THEN
    RAISE EXCEPTION 'p_success is required' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.integration_logs
    (service, direction, status_code, request_summary, response_summary, duration_ms)
  VALUES (
    'supabase-storage',
    'outbound',
    CASE WHEN p_status_code BETWEEN 100 AND 599 THEN p_status_code ELSE NULL END,
    p_operation || ' uid=' || v_uid::text,
    CASE WHEN p_success THEN 'success' ELSE 'error' END,
    CASE WHEN p_duration_ms BETWEEN 0 AND 600000 THEN p_duration_ms ELSE NULL END
  );
END;
$$;

ALTER FUNCTION "public"."log_storage_integration"("p_operation" "text", "p_success" boolean, "p_status_code" integer, "p_duration_ms" integer) OWNER TO "postgres";

-- Data-api-grant-alignment: explicit grants required since the auto-grant
-- default was revoked (20260607120000). authenticated is the intended caller;
-- anon is deliberately excluded (uploads require a session anyway).
REVOKE ALL ON FUNCTION "public"."log_storage_integration"("p_operation" "text", "p_success" boolean, "p_status_code" integer, "p_duration_ms" integer) FROM PUBLIC, "anon";
GRANT EXECUTE ON FUNCTION "public"."log_storage_integration"("p_operation" "text", "p_success" boolean, "p_status_code" integer, "p_duration_ms" integer) TO "authenticated", "service_role";

COMMENT ON FUNCTION "public"."log_storage_integration"("p_operation" "text", "p_success" boolean, "p_status_code" integer, "p_duration_ms" integer) IS
'Client-callable integration logging for direct-to-Storage operations (avatar uploads). '
'SECURITY DEFINER bypasses integration_logs FORCE RLS. Authenticated-only (auth.uid() gate); '
'operation allowlisted, summaries composed server-side (no caller free text), status/duration bounds-checked. '
'The narrow exception to the service_role-only log_* hardening -- see migration header for rationale.';
