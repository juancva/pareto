-- ============================================================
-- Slice 2 — DB hardening (RLS + RPC + migration safety)
-- ============================================================
-- Six critical findings from async 5-reviewer review of slice 2:
--   SEC-S2-001: profiles missing length CHECK on user-facing text columns
--   SEC-S2-002: create_user_file does not bind storage_path to caller UID
--   S2-DB-C01:  get_admin_audit_logs ILIKE bypasses functional GIN indexes
--   S2-EC01:    user_consents SELECT policy missing TO authenticated
--   S2-EC02:    audit/log tables lack append-only triggers (mutation-only by RPC)
--   S2-EC03:    auto_create_profile lacks IF EXISTS idempotency front-guard
-- ============================================================


-- ============================================================
-- SEC-S2-001: profiles length CHECK constraints
-- ============================================================
-- The update_my_profile RPC validates length (2..100) but is bypassable via direct
-- supabase.from('profiles').update({...}) from the browser (own-row RLS passes,
-- protect_profile_fields trigger does not touch these columns). Table-level CHECK
-- closes the "never trust frontend" gap and prevents text-bloat DoS.

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_first_name_max_length
    CHECK (first_name IS NULL OR char_length(first_name) <= 100),
  ADD CONSTRAINT profiles_last_name_max_length
    CHECK (last_name IS NULL OR char_length(last_name) <= 100),
  ADD CONSTRAINT profiles_avatar_url_max_length
    CHECK (avatar_url IS NULL OR char_length(avatar_url) <= 2048),
  ADD CONSTRAINT profiles_timezone_max_length
    CHECK (timezone IS NULL OR char_length(timezone) <= 100);


-- ============================================================
-- SEC-S2-002: create_user_file binds storage_path to caller UID
-- ============================================================
-- Storage RLS already prevents binary access across owners. This adds defense-
-- in-depth by ensuring the user_files metadata row's storage_path always begins
-- with the caller's UID. Without this, a caller could register a row pointing at
-- another user's storage path; any downstream RPC that derives a download URL
-- from user_files.storage_path (without re-checking) would leak.

CREATE OR REPLACE FUNCTION public.create_user_file(
  p_bucket text,
  p_storage_path text,
  p_file_name text,
  p_file_size bigint,
  p_mime_type text,
  p_entity_type text DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_temp', 'pg_catalog', 'public'
AS $$
DECLARE
  v_uid     uuid;
  v_file_id uuid;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated'
      USING ERRCODE = '28000';
  END IF;

  IF p_bucket IS NULL OR length(trim(p_bucket)) = 0 THEN
    RAISE EXCEPTION 'bucket is required'
      USING ERRCODE = '22023';
  END IF;
  IF p_storage_path IS NULL OR length(trim(p_storage_path)) = 0 THEN
    RAISE EXCEPTION 'storage_path is required'
      USING ERRCODE = '22023';
  END IF;

  -- SEC-S2-002: storage_path must be owned by the caller (UID prefix).
  -- Matches the storage policy contract: bucket policies enforce {uid}/<path> at
  -- the binary layer; this enforces the same at the metadata layer.
  IF p_storage_path !~ ('^' || v_uid::text || '/') THEN
    RAISE EXCEPTION 'storage_path must be prefixed with caller UID'
      USING ERRCODE = '42501';
  END IF;

  IF p_file_name IS NULL OR length(trim(p_file_name)) = 0 THEN
    RAISE EXCEPTION 'file_name is required'
      USING ERRCODE = '22023';
  END IF;
  IF p_file_size IS NULL OR p_file_size <= 0 THEN
    RAISE EXCEPTION 'file_size must be positive'
      USING ERRCODE = '22023';
  END IF;
  IF p_mime_type IS NULL OR length(trim(p_mime_type)) = 0 THEN
    RAISE EXCEPTION 'mime_type is required'
      USING ERRCODE = '22023';
  END IF;

  IF p_entity_type IS NOT NULL AND NOT public.is_valid_entity_type(p_entity_type) THEN
    RAISE EXCEPTION 'Invalid entity_type: %', p_entity_type
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.user_files (
    user_id, bucket, storage_path, file_name, file_size, mime_type,
    entity_type, is_confirmed, created_by, updated_by
  ) VALUES (
    v_uid, p_bucket, p_storage_path, p_file_name, p_file_size, p_mime_type,
    p_entity_type, false, v_uid, v_uid
  )
  RETURNING id INTO v_file_id;

  RETURN json_build_object('file_id', v_file_id);
END;
$$;


-- ============================================================
-- S2-DB-C01: get_admin_audit_logs wraps text search with immutable_unaccent
-- ============================================================
-- The 3 GIN indexes on profiles.first_name / last_name / email are functional
-- (idx_profiles_*_trgm on immutable_unaccent(col)). Raw ILIKE cannot hit them
-- and the planner falls back to Seq Scan on every audit search. Wrapping the
-- predicates with immutable_unaccent (matching the indexes' definition) lets
-- the planner use trigram GIN. Also makes search accent-insensitive (cafe vs
-- café), consistent with get_admin_users.
--
-- audit_logs columns (action, entity_type, entity_id) do not have functional
-- indexes; ILIKE is fine there (Seq Scan is the only plan anyway). Wrapping
-- them with immutable_unaccent is OPTIONAL but kept consistent for forks that
-- may add the indexes later.

CREATE OR REPLACE FUNCTION public.get_admin_audit_logs(
  p_cursor text DEFAULT NULL,
  p_page_size integer DEFAULT 20,
  p_search text DEFAULT NULL,
  p_user_id uuid DEFAULT NULL,
  p_action text DEFAULT NULL,
  p_entity_type text DEFAULT NULL,
  p_date_from timestamptz DEFAULT NULL,
  p_date_to timestamptz DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO 'pg_temp', 'pg_catalog', 'public'
AS $_$
DECLARE
  v_cursor_ts      timestamptz;
  v_cursor_id      uuid;
  v_cursor_json    json;
  v_safe_size      int;
  v_safe_search    text;
  v_unaccent_search text;
  v_is_uuid_search boolean;
  v_logs           json;
  v_row_count      int;
  v_has_more       boolean;
  v_next_cursor    text;
  v_last_ts        timestamptz;
  v_last_id        uuid;
  v_total_count    int;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied'
      USING ERRCODE = '42501';
  END IF;

  v_safe_size := GREATEST(LEAST(p_page_size, 100), 1);

  v_safe_search := COALESCE(TRIM(p_search), '');
  v_safe_search := replace(replace(replace(v_safe_search, '\', '\\'), '%', '\%'), '_', '\_');
  v_unaccent_search := public.immutable_unaccent(v_safe_search);

  v_is_uuid_search := v_safe_search ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';

  IF p_cursor IS NULL THEN

    IF v_safe_search = '' AND p_user_id IS NULL AND p_action IS NULL
       AND p_entity_type IS NULL AND p_date_from IS NULL AND p_date_to IS NULL THEN
      SELECT reltuples::int INTO v_total_count
      FROM pg_class WHERE relname = 'audit_logs';

      IF v_total_count < 0 THEN
        SELECT COUNT(*)::int INTO v_total_count FROM public.audit_logs;
      END IF;

    ELSIF v_safe_search = '' THEN
      SELECT COUNT(*)::int INTO v_total_count
      FROM public.audit_logs al
      WHERE (p_user_id IS NULL OR al.user_id = p_user_id)
        AND (p_action IS NULL OR al.action = p_action)
        AND (p_entity_type IS NULL OR al.entity_type = p_entity_type)
        AND (p_date_from IS NULL OR al.created_at >= p_date_from)
        AND (p_date_to IS NULL OR al.created_at <= p_date_to);

    ELSE
      SELECT COUNT(*)::int INTO v_total_count
      FROM (
        SELECT al.id
        FROM public.audit_logs al
        WHERE (
          public.immutable_unaccent(al.action) ILIKE '%' || v_unaccent_search || '%'
          OR public.immutable_unaccent(al.entity_type) ILIKE '%' || v_unaccent_search || '%'
          OR public.immutable_unaccent(al.entity_id) ILIKE '%' || v_unaccent_search || '%'
          OR (v_is_uuid_search AND al.id = p_search::uuid)
        )
        AND (p_user_id IS NULL OR al.user_id = p_user_id)
        AND (p_action IS NULL OR al.action = p_action)
        AND (p_entity_type IS NULL OR al.entity_type = p_entity_type)
        AND (p_date_from IS NULL OR al.created_at >= p_date_from)
        AND (p_date_to IS NULL OR al.created_at <= p_date_to)

        UNION

        SELECT al.id
        FROM public.audit_logs al
        JOIN public.profiles p ON al.user_id = p.id
        WHERE (
          public.immutable_unaccent(p.first_name) ILIKE '%' || v_unaccent_search || '%'
          OR public.immutable_unaccent(p.last_name) ILIKE '%' || v_unaccent_search || '%'
          OR public.immutable_unaccent(p.email) ILIKE '%' || v_unaccent_search || '%'
        )
        AND (p_user_id IS NULL OR al.user_id = p_user_id)
        AND (p_action IS NULL OR al.action = p_action)
        AND (p_entity_type IS NULL OR al.entity_type = p_entity_type)
        AND (p_date_from IS NULL OR al.created_at >= p_date_from)
        AND (p_date_to IS NULL OR al.created_at <= p_date_to)
      ) combined;

    END IF;

  ELSE
    v_total_count := NULL;
  END IF;

  IF p_cursor IS NOT NULL THEN
    BEGIN
      v_cursor_json := convert_from(decode(p_cursor, 'base64'), 'UTF8')::json;
      v_cursor_ts := (v_cursor_json->>'created_at')::timestamptz;
      v_cursor_id := (v_cursor_json->>'id')::uuid;
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION 'Invalid cursor'
        USING ERRCODE = '22023';
    END;
  END IF;

  SELECT
    COALESCE(json_agg(row_to_json(r)), '[]'::json),
    COALESCE(count(*)::int, 0)
  INTO v_logs, v_row_count
  FROM (
    SELECT
      al.id,
      al.user_id,
      p.first_name   AS user_first_name,
      p.last_name    AS user_last_name,
      p.email        AS user_email,
      p.avatar_url   AS user_avatar_url,
      p.updated_at   AS user_updated_at,
      al.action,
      al.entity_type,
      al.entity_id,
      al.before_data,
      al.after_data,
      al.ip_address,
      al.created_at
    FROM public.audit_logs al
    LEFT JOIN public.profiles p ON al.user_id = p.id
    WHERE
      (v_cursor_ts IS NULL OR (al.created_at, al.id) < (v_cursor_ts, v_cursor_id))
      AND (
        v_safe_search = '' OR (
          public.immutable_unaccent(al.action) ILIKE '%' || v_unaccent_search || '%'
          OR public.immutable_unaccent(al.entity_type) ILIKE '%' || v_unaccent_search || '%'
          OR public.immutable_unaccent(al.entity_id) ILIKE '%' || v_unaccent_search || '%'
          OR (v_is_uuid_search AND al.id = p_search::uuid)
          OR al.user_id IN (
            SELECT id FROM public.profiles
            WHERE public.immutable_unaccent(first_name) ILIKE '%' || v_unaccent_search || '%'
               OR public.immutable_unaccent(last_name) ILIKE '%' || v_unaccent_search || '%'
               OR public.immutable_unaccent(email) ILIKE '%' || v_unaccent_search || '%'
          )
        )
      )
      AND (p_user_id IS NULL OR al.user_id = p_user_id)
      AND (p_action IS NULL OR al.action = p_action)
      AND (p_entity_type IS NULL OR al.entity_type = p_entity_type)
      AND (p_date_from IS NULL OR al.created_at >= p_date_from)
      AND (p_date_to IS NULL OR al.created_at <= p_date_to)
    ORDER BY al.created_at DESC, al.id DESC
    LIMIT v_safe_size + 1
  ) r;

  v_has_more := v_row_count > v_safe_size;

  IF v_has_more THEN
    SELECT json_agg(row_to_json(t))
    INTO v_logs
    FROM (
      SELECT r.*
      FROM json_to_recordset(v_logs) AS r(
        id uuid,
        user_id uuid,
        user_first_name text,
        user_last_name text,
        user_email text,
        user_avatar_url text,
        user_updated_at timestamptz,
        action text,
        entity_type text,
        entity_id text,
        before_data jsonb,
        after_data jsonb,
        ip_address text,
        created_at timestamptz
      )
      LIMIT v_safe_size
    ) t;

    v_last_ts := ((v_logs->>(v_safe_size - 1))::json->>'created_at')::timestamptz;
    v_last_id := ((v_logs->>(v_safe_size - 1))::json->>'id')::uuid;

    v_next_cursor := encode(
      convert_to(
        json_build_object('created_at', v_last_ts, 'id', v_last_id)::text,
        'UTF8'
      ),
      'base64'
    );
  ELSE
    v_next_cursor := NULL;
  END IF;

  RETURN json_build_object(
    'data',        v_logs,
    'has_more',    v_has_more,
    'next_cursor', v_next_cursor,
    'total_count', v_total_count
  );
END;
$_$;


-- ============================================================
-- S2-EC01: user_consents SELECT policy explicit TO authenticated
-- ============================================================
-- Sibling INSERT policy already has TO authenticated; the SELECT did not.
-- NULL = uid() evaluates to NULL (deny by default) so no leak today, but the
-- inconsistency is one regression away from a GDPR consent log exposure.

DROP POLICY IF EXISTS "users_read_own_consents" ON public.user_consents;
CREATE POLICY "users_read_own_consents"
  ON public.user_consents
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);


-- ============================================================
-- S2-EC02: append-only triggers on audit + log tables
-- ============================================================
-- These tables have NO INSERT/UPDATE/DELETE policies (writes go through
-- SECURITY DEFINER log_* RPCs only). RLS + REVOKE EXECUTE close the standard
-- attack paths today. The append-only trigger is defense-in-depth: even if a
-- future migration adds an UPDATE policy "to fix admin tooling", the trigger
-- raises and the audit trail stays immutable. Same pattern for the 5 log
-- tables plus user_consents (GDPR Article 7 immutability).

CREATE OR REPLACE FUNCTION public.enforce_append_only()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Table % is append-only; UPDATE and DELETE are not permitted', TG_TABLE_NAME
    USING ERRCODE = '42501';
END;
$$;

COMMENT ON FUNCTION public.enforce_append_only() IS
  'Raise on UPDATE or DELETE. Attach to log / audit / consent tables that must '
  'remain immutable for compliance or forensic integrity.';

DROP TRIGGER IF EXISTS append_only_audit_logs ON public.audit_logs;
CREATE TRIGGER append_only_audit_logs
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.enforce_append_only();

DROP TRIGGER IF EXISTS append_only_email_logs ON public.email_logs;
CREATE TRIGGER append_only_email_logs
  BEFORE UPDATE OR DELETE ON public.email_logs
  FOR EACH ROW EXECUTE FUNCTION public.enforce_append_only();

DROP TRIGGER IF EXISTS append_only_integration_logs ON public.integration_logs;
CREATE TRIGGER append_only_integration_logs
  BEFORE UPDATE OR DELETE ON public.integration_logs
  FOR EACH ROW EXECUTE FUNCTION public.enforce_append_only();

DROP TRIGGER IF EXISTS append_only_system_logs ON public.system_logs;
CREATE TRIGGER append_only_system_logs
  BEFORE UPDATE OR DELETE ON public.system_logs
  FOR EACH ROW EXECUTE FUNCTION public.enforce_append_only();

DROP TRIGGER IF EXISTS append_only_analytics_events ON public.analytics_events;
CREATE TRIGGER append_only_analytics_events
  BEFORE UPDATE OR DELETE ON public.analytics_events
  FOR EACH ROW EXECUTE FUNCTION public.enforce_append_only();

DROP TRIGGER IF EXISTS append_only_user_consents ON public.user_consents;
CREATE TRIGGER append_only_user_consents
  BEFORE UPDATE OR DELETE ON public.user_consents
  FOR EACH ROW EXECUTE FUNCTION public.enforce_append_only();


-- ============================================================
-- S2-EC03: auto_create_profile idempotent front-guard
-- ============================================================
-- The C05 EXCEPTION block (slice 1) rolls back cleanly when org or profile
-- INSERT fails. Adding an IF EXISTS front-guard means if a profile already
-- exists for NEW.id (e.g., admin re-running a migration, or some retry path
-- causes the trigger to fire twice for the same auth user), the function
-- returns NEW silently instead of erroring + rolling back the entire signup.
-- Today the trigger fires once per auth.users INSERT, but the guard is cheap
-- insurance for forks that add retry logic or replay events.

CREATE OR REPLACE FUNCTION public.auto_create_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_temp', 'pg_catalog', 'public'
AS $$
DECLARE
  v_org_id       uuid;
  v_display_name text;
BEGIN
  -- S2-EC03: idempotency guard. If a profile already exists for this auth user,
  -- return silently. Prevents duplicate-key crashes if the trigger somehow
  -- fires twice (replay, retry, manual fix-up scripts).
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = NEW.id) THEN
    RETURN NEW;
  END IF;

  v_display_name := LEFT(TRIM(COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data->>'first_name'), ''),
    split_part(NEW.email, '@', 1)
  )), 85);

  INSERT INTO public.organizations (name, slug, is_name_custom, created_by, updated_by)
  VALUES (
    v_display_name || '''s organization',
    'org-' || gen_random_uuid()::text,
    false,
    NEW.id,
    NEW.id
  )
  RETURNING id INTO v_org_id;

  INSERT INTO public.profiles (id, email, first_name, last_name, organization_id, app_role, org_role, created_by, updated_by)
  VALUES (
    NEW.id,
    NEW.email,
    NULLIF(TRIM(NEW.raw_user_meta_data->>'first_name'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data->>'last_name'), ''),
    v_org_id,
    'standard',
    'owner',
    NEW.id,
    NEW.id
  );

  RETURN NEW;

EXCEPTION WHEN OTHERS THEN
  PERFORM public.log_event(
    'error',
    'trigger/auto_create_profile',
    'Failed to create org or profile for user ' || NEW.id::text,
    jsonb_build_object(
      'user_id',   NEW.id,
      'email',     NEW.email,
      'sqlerrm',   SQLERRM,
      'sqlstate',  SQLSTATE
    )
  );
  RAISE;
END;
$$;

COMMENT ON FUNCTION public.auto_create_profile() IS
  'Auto-creates organization and profile with owner role when a new '
  'auth.users row is inserted. Idempotent (front-guards on existing profile). '
  'EXCEPTION block logs + re-raises on failure to ensure auth user creation '
  'also aborts (no ghost users without profiles).';
