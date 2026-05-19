-- Migration: align search_path on upsert_legal_page and is_valid_entity_type
--
-- Task B4 (pattern audit 2026-05-19): two functions in the squashed baseline
-- have search_path SET clauses that deviate from the canonical form used by
-- every other function in this project.
--
-- Canonical form: SET search_path = 'pg_temp', 'pg_catalog', 'public'
--
-- Current deltas in the baseline:
--   - upsert_legal_page  : missing 'public'   (has only 'pg_temp', 'pg_catalog')
--   - is_valid_entity_type: missing 'pg_temp' (has only 'pg_catalog', 'public')
--
-- Why it matters: putting 'pg_temp' first hardens against search_path
-- hijacking (a SECURITY DEFINER concern), and including 'public' makes the
-- function's references unambiguous and consistent with the rest of the schema.
-- Bodies, signatures, ownership, and grants are unchanged.
--
-- Strategy: CREATE OR REPLACE FUNCTION for both. No downtime, no signature
-- change, no caller impact.

-- ---------------------------------------------------------------------------
-- 1. upsert_legal_page: add 'public' to search_path
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION "public"."upsert_legal_page"(
  "p_slug" "text",
  "p_title" "text",
  "p_content_html" "text",
  "p_is_published" boolean,
  "p_expected_updated_at" timestamp with time zone DEFAULT NULL::timestamp with time zone,
  "p_actor_id" "uuid" DEFAULT NULL::"uuid"
) RETURNS json
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_temp', 'pg_catalog', 'public'
    AS $$
DECLARE
  v_uid           uuid;
  v_app_role      text;
  v_result        json;
BEGIN
  -- Defense-in-depth: only service_role may pass an explicit p_actor_id.
  -- Any other role attempting to spoof an actor must use their JWT identity.
  IF p_actor_id IS NOT NULL AND (SELECT auth.role()) <> 'service_role' THEN
    RAISE EXCEPTION 'p_actor_id can only be set by service_role callers'
      USING ERRCODE = '42501';
  END IF;

  -- Service-role callers (server actions, Edge Functions) pass the
  -- verified admin id directly. Other callers fall back to the JWT.
  v_uid := COALESCE(p_actor_id, (SELECT auth.uid()));
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '28000';
  END IF;

  SELECT app_role INTO v_app_role
    FROM public.profiles
   WHERE id = v_uid AND deleted_at IS NULL AND is_active = true;

  IF v_app_role IS NULL THEN
    RAISE EXCEPTION 'Account not found or deactivated' USING ERRCODE = '28000';
  END IF;

  IF v_app_role <> 'admin' THEN
    RAISE EXCEPTION 'Only admins can manage legal pages' USING ERRCODE = '42501';
  END IF;

  IF p_expected_updated_at IS NOT NULL THEN
    DECLARE
      v_current_updated_at timestamptz;
    BEGIN
      SELECT updated_at INTO v_current_updated_at
        FROM public.legal_pages
       WHERE slug = p_slug
       FOR UPDATE;

      IF v_current_updated_at IS NOT NULL
         AND v_current_updated_at <> p_expected_updated_at THEN
        RAISE EXCEPTION 'concurrent_modification'
          USING ERRCODE = '40001',
                DETAIL = json_build_object(
                  'current_updated_at', v_current_updated_at
                )::text;
      END IF;
    END;
  END IF;

  INSERT INTO public.legal_pages (slug, title, content_html, is_published, published_at, created_by, updated_by)
  VALUES (p_slug, p_title, p_content_html, p_is_published,
          CASE WHEN p_is_published THEN now() ELSE NULL END, v_uid, v_uid)
  ON CONFLICT (slug) DO UPDATE SET
    title        = EXCLUDED.title,
    content_html = EXCLUDED.content_html,
    is_published = EXCLUDED.is_published,
    published_at = CASE
                     WHEN EXCLUDED.is_published AND NOT legal_pages.is_published THEN now()
                     WHEN NOT EXCLUDED.is_published THEN NULL
                     ELSE legal_pages.published_at
                   END,
    updated_by   = v_uid,
    deleted_at   = NULL,
    deleted_by   = NULL
  RETURNING json_build_object(
    'id', id, 'slug', slug, 'title', title, 'content_html', content_html,
    'is_published', is_published, 'published_at', published_at,
    'updated_at', updated_at, 'updated_by', updated_by,
    'updated_by_name', CASE
      WHEN updated_by IS NULL THEN NULL::text
      ELSE COALESCE(
        (SELECT COALESCE(NULLIF(trim(concat_ws(' ', pr.first_name, pr.last_name)), ''), pr.email)
         FROM public.profiles pr WHERE pr.id = updated_by AND pr.deleted_at IS NULL LIMIT 1),
        'Unknown user')
    END
  ) INTO v_result;

  RETURN v_result;
END;
$$;

-- ---------------------------------------------------------------------------
-- 2. is_valid_entity_type: add 'pg_temp' to search_path (and keep canonical order)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION "public"."is_valid_entity_type"("p_value" "text") RETURNS boolean
    LANGUAGE "sql" IMMUTABLE PARALLEL SAFE
    SET "search_path" TO 'pg_temp', 'pg_catalog', 'public'
    AS $$
  SELECT p_value IN (
    'general', 'documents', 'invoices', 'receipts', 'avatars', 'attachments'
  );
$$;

-- ---------------------------------------------------------------------------
-- ROLLBACK (manual; not auto-run)
-- ---------------------------------------------------------------------------
-- ROLLBACK upsert_legal_page (restore previous SET clause):
--   CREATE OR REPLACE FUNCTION "public"."upsert_legal_page"(
--     "p_slug" "text", "p_title" "text", "p_content_html" "text",
--     "p_is_published" boolean,
--     "p_expected_updated_at" timestamp with time zone DEFAULT NULL::timestamp with time zone,
--     "p_actor_id" "uuid" DEFAULT NULL::"uuid"
--   ) RETURNS json
--       LANGUAGE "plpgsql" SECURITY DEFINER
--       SET "search_path" TO 'pg_temp', 'pg_catalog'
--       AS $$ ... (same body) ... $$;
--
-- ROLLBACK is_valid_entity_type (restore previous SET clause):
--   CREATE OR REPLACE FUNCTION "public"."is_valid_entity_type"("p_value" "text") RETURNS boolean
--       LANGUAGE "sql" IMMUTABLE PARALLEL SAFE
--       SET "search_path" TO 'pg_catalog', 'public'
--       AS $$ SELECT p_value IN ('general','documents','invoices','receipts','avatars','attachments'); $$;
