-- Harden upsert_legal_page against p_actor_id privilege escalation.
--
-- Background: the function accepts an optional p_actor_id parameter and uses it
-- as the authority for the admin role check:
--   v_uid := COALESCE(p_actor_id, (SELECT auth.uid()));
--
-- Today this is safe because REVOKE...FROM PUBLIC + GRANT TO service_role means
-- only service_role callers can invoke the function. The server action verifies
-- the admin identity and passes p_actor_id.
--
-- Defense-in-depth: if grants drift in the future (someone adds GRANT TO
-- authenticated by mistake), an authenticated user could pass a known admin uid
-- as p_actor_id and bypass the role check entirely. Guard against this by
-- asserting that any caller passing p_actor_id MUST be service_role.
--
-- Security-reviewer finding bonus #1 from overnight QA 2026-05-09.
-- Only change vs baseline: lines 12-16 below (new guard). Rest of the body is
-- preserved verbatim from 20260505135208_squashed_baseline.sql.

CREATE OR REPLACE FUNCTION "public"."upsert_legal_page"(
  "p_slug" "text",
  "p_title" "text",
  "p_content_html" "text",
  "p_is_published" boolean,
  "p_expected_updated_at" timestamp with time zone DEFAULT NULL::timestamp with time zone,
  "p_actor_id" "uuid" DEFAULT NULL::"uuid"
) RETURNS json
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_temp', 'pg_catalog'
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

COMMENT ON FUNCTION "public"."upsert_legal_page"(
  "p_slug" "text",
  "p_title" "text",
  "p_content_html" "text",
  "p_is_published" boolean,
  "p_expected_updated_at" timestamp with time zone,
  "p_actor_id" "uuid"
) IS 'Create or update a legal page (terms / privacy). Admin-only. service_role only: authenticated callers must go through the upsertLegalPageAction server action, which sanitizes HTML before invoking this RPC with the verified admin id. Hardened 2026-05-10: rejects p_actor_id from non-service_role callers.';
