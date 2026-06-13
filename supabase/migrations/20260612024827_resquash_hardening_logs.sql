-- Logging / Audit Hardening (Phase 1)
--
-- Forward-only, additive migration that fixes three issues found in a logging/audit
-- audit of the squashed baseline (20260524035451_squashed_baseline.sql). No table is
-- dropped, no column changes, no data is mutated.
--
-- Fix 1 (CRITICAL): the three audit_logs trigram GIN indexes were built on the RAW
--   columns, but get_admin_audit_logs searches public.immutable_unaccent(col), so the
--   indexes never matched the predicate. Result: a seq scan on every search AND wasted
--   write/maintenance cost on every insert. Rebuilt to wrap immutable_unaccent so they
--   match the predicate, mirroring the proven idx_profiles_email_trgm.
-- Fix 2 (should-fix): pg_dump emitted GRANT ALL to anon/authenticated on every log table,
--   which includes TRUNCATE / DELETE / UPDATE / INSERT. TRUNCATE is NOT governed by RLS or
--   the append-only trigger, so it was a silent privilege gap. Revoke the dangerous DML;
--   SELECT stays (RLS gates reads), service_role stays (app writes go through SECURITY
--   DEFINER RPCs that run as owner). Zero functional impact.
-- Fix 3 (should-fix): get_admin_audit_logs used an UNBOUNDED COUNT(*) as the reltuples
--   fallback. reltuples is -1 on a freshly reset/restored DB (exactly the post-squash
--   state), so the first unfiltered listing could full-scan the whole table. Capped at
--   10000 so the count can never become a full table scan.


-- =====================================================================================
-- Fix 1: rebuild audit_logs trigram GIN indexes to match the search predicate
-- =====================================================================================
--
-- The predicate in get_admin_audit_logs is:
--   public.immutable_unaccent(al.action)      ILIKE '%...%'
--   public.immutable_unaccent(al.entity_type) ILIKE '%...%'
--   public.immutable_unaccent(al.entity_id)   ILIKE '%...%'
-- An index on the raw column (gin (action gin_trgm_ops)) cannot serve a predicate that
-- wraps the column in immutable_unaccent(). The expression in the index MUST match the
-- expression in the WHERE clause. immutable_unaccent is IMMUTABLE STRICT (see baseline
-- ~line 1698), which is what makes it index-legal.
--
-- We use plain DROP/CREATE (NOT CONCURRENTLY) on purpose: Supabase migrations run inside
-- a single transaction and CREATE INDEX CONCURRENTLY cannot run in a transaction block;
-- the squashed baseline also has no data, so there is no lock-duration concern here.
-- FORKS WITH LIVE PROD DATA: do not copy this verbatim. Rebuild these three indexes
-- CONCURRENTLY out-of-band (outside a migration transaction) to avoid an ACCESS EXCLUSIVE
-- lock on a populated audit_logs table.

DROP INDEX IF EXISTS "public"."idx_audit_logs_action_trgm";
CREATE INDEX "idx_audit_logs_action_trgm"
  ON "public"."audit_logs"
  USING "gin" ("public"."immutable_unaccent"("action") "extensions"."gin_trgm_ops");

DROP INDEX IF EXISTS "public"."idx_audit_logs_entity_id_trgm";
CREATE INDEX "idx_audit_logs_entity_id_trgm"
  ON "public"."audit_logs"
  USING "gin" ("public"."immutable_unaccent"("entity_id") "extensions"."gin_trgm_ops");

DROP INDEX IF EXISTS "public"."idx_audit_logs_entity_type_trgm";
CREATE INDEX "idx_audit_logs_entity_type_trgm"
  ON "public"."audit_logs"
  USING "gin" ("public"."immutable_unaccent"("entity_type") "extensions"."gin_trgm_ops");


-- =====================================================================================
-- Fix 2: least privilege on append-only / log tables
-- =====================================================================================
--
-- Revoke the write DML (and TRUNCATE/REFERENCES/TRIGGER) from anon + authenticated on
-- every append-only log table. SELECT is intentionally NOT revoked (RLS already gates
-- reads). service_role grants are intentionally NOT revoked (the app writes through
-- SECURITY DEFINER RPCs running as the table owner, not as anon/authenticated).
--
-- TRUNCATE is the load-bearing reason: it is not blocked by RLS and not blocked by the
-- enforce_append_only BEFORE-trigger (that trigger only fires per-row on UPDATE/DELETE,
-- not on TRUNCATE), so GRANT ALL left a silent path to wipe an audit table.
--
-- 7 append-only/log tables: 6 are defined in the squashed baseline (audit_logs,
-- email_logs, system_logs, integration_logs, analytics_events, user_consents) and
-- email_events is added by a later migration (20260525194545_email_events.sql). The DO
-- block below is table-existence-guarded (to_regclass) so it is idempotent AND covers
-- email_events whether or not the running branch has applied that later migration yet.

DO $$
DECLARE
  log_tables text[] := ARRAY[
    'audit_logs',
    'email_logs',
    'system_logs',
    'integration_logs',
    'analytics_events',
    'email_events',   -- added by 20260525194545; to_regclass guard keeps the loop safe pre/post that migration
    'user_consents'
  ];
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY log_tables LOOP
    IF to_regclass('public.' || quote_ident(tbl)) IS NOT NULL THEN
      EXECUTE format(
        'REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.%I FROM anon, authenticated',
        tbl
      );
    END IF;
  END LOOP;
END $$;


-- =====================================================================================
-- Fix 3: bound the reltuples COUNT fallback in get_admin_audit_logs
-- =====================================================================================
--
-- Recreated with the EXACT signature, return shape, search_path ('' empty), STABLE
-- SECURITY DEFINER settings, and all other logic preserved. The ONLY change is the
-- reltuples-fallback branch: the previous unbounded `COUNT(*) FROM public.audit_logs`
-- is replaced with a count capped at 10000 rows, so on a freshly reset/restored DB
-- (reltuples = -1) the fast path can never degrade into a full table scan.
-- ANALYZE at the end of this migration populates reltuples on the first read so the
-- estimate path is used instead of the capped fallback once stats exist.

CREATE OR REPLACE FUNCTION "public"."get_admin_audit_logs"("p_cursor" "text" DEFAULT NULL::"text", "p_page_size" integer DEFAULT 20, "p_search" "text" DEFAULT NULL::"text", "p_user_id" "uuid" DEFAULT NULL::"uuid", "p_action" "text" DEFAULT NULL::"text", "p_entity_type" "text" DEFAULT NULL::"text", "p_date_from" timestamp with time zone DEFAULT NULL::timestamp with time zone, "p_date_to" timestamp with time zone DEFAULT NULL::timestamp with time zone) RETURNS json
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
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
        -- Capped fallback: reltuples is -1 on a freshly reset/restored DB. Counting at
        -- most 10000 rows keeps this branch from full-scanning a large table. ANALYZE
        -- (run at the end of this migration) populates reltuples so the estimate path
        -- above is used on subsequent reads.
        SELECT count(*)::int INTO v_total_count
        FROM (SELECT 1 FROM public.audit_logs LIMIT 10000) capped;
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

-- Populate reltuples so the estimate path (not the capped fallback) is used on the
-- first read after a reset/restore.
ANALYZE public.audit_logs;
