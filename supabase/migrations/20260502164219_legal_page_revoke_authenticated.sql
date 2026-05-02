-- Wave 3F: close direct-RPC bypass on upsert_legal_page.
--
-- Threat: an authenticated admin could open browser devtools and call
-- supabase.rpc('upsert_legal_page', { p_content_html: '<script>...' })
-- bypassing the sanitizeLegalPageHtml step that lives in the Next.js
-- server action. The RPC stores content_html verbatim, so unsanitized
-- payloads would render as XSS on the public /legal/* pages.
--
-- Fix:
--   1. Add an optional p_actor_id parameter so service-role callers
--      (the upsertLegalPageAction server action) can pass the verified
--      admin's id explicitly. Default NULL preserves the auth.uid()
--      contract for any remaining direct callers.
--   2. REVOKE EXECUTE from authenticated. Direct devtools calls now
--      get HTTP 401 / function_does_not_exist. Only service_role can
--      reach the RPC.
--
-- The withAction guard="admin" in the server action still validates
-- that the request comes from a real admin session before invoking
-- the service client; service_role is never used to skip auth, only
-- to call the RPC after auth has already succeeded.
--
-- Note for mobile: packages/hooks/useUpsertLegalPage calls this RPC
-- from the user-scoped client. After this migration that path returns
-- 401. There are no mobile admin screens today; when mobile adds one,
-- it must go through an Edge Function (service-role + admin re-check),
-- mirroring the web pattern.

-- Step 1: drop the 5-arg signature so we can add p_actor_id without
-- ambiguity (Postgres dispatches by argument count).
DROP FUNCTION IF EXISTS public.upsert_legal_page(text, text, text, boolean, timestamptz);

-- Step 2: re-create with optional p_actor_id (6 args).
CREATE OR REPLACE FUNCTION public.upsert_legal_page(
  p_slug text,
  p_title text,
  p_content_html text,
  p_is_published boolean,
  p_expected_updated_at timestamptz DEFAULT NULL,
  p_actor_id uuid DEFAULT NULL
) RETURNS json
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path TO 'pg_temp', 'pg_catalog'
AS $$
DECLARE
  v_uid           uuid;
  v_app_role      text;
  v_result        json;
BEGIN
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

-- Step 3: lock down grants. Only service_role can execute now.
-- Authenticated admins must go through the server action (which uses
-- the service client + sanitizes HTML before reaching the RPC).
REVOKE ALL ON FUNCTION public.upsert_legal_page(text, text, text, boolean, timestamptz, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.upsert_legal_page(text, text, text, boolean, timestamptz, uuid) FROM anon;
REVOKE ALL ON FUNCTION public.upsert_legal_page(text, text, text, boolean, timestamptz, uuid) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.upsert_legal_page(text, text, text, boolean, timestamptz, uuid) TO service_role;

ALTER FUNCTION public.upsert_legal_page(text, text, text, boolean, timestamptz, uuid) OWNER TO postgres;

COMMENT ON FUNCTION public.upsert_legal_page(text, text, text, boolean, timestamptz, uuid) IS
  'Create or update a legal page (terms / privacy). Admin-only. service_role only: '
  'authenticated callers must go through the upsertLegalPageAction server action, '
  'which sanitizes HTML before invoking this RPC with the verified admin id.';
