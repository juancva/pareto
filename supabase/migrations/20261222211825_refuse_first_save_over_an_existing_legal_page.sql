-- replaces upsert_legal_page from 20260612024824_squashed_baseline.sql
CREATE OR REPLACE FUNCTION public.upsert_legal_page(p_slug text, p_title text, p_content_html text, p_is_published boolean, p_expected_updated_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_actor_id uuid DEFAULT NULL::uuid) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
DECLARE
  v_uid           uuid;
  v_app_role      text;
  v_result        json;
  v_current_updated_at timestamptz;
BEGIN
  IF p_actor_id IS NOT NULL AND (SELECT auth.role()) <> 'service_role' THEN
    RAISE EXCEPTION 'p_actor_id can only be set by service_role callers'
      USING ERRCODE = '42501';
  END IF;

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

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('legal_pages:' || p_slug, 0));

  SELECT updated_at INTO v_current_updated_at
    FROM public.legal_pages
   WHERE slug = p_slug AND deleted_at IS NULL
   FOR UPDATE;

  IF v_current_updated_at IS DISTINCT FROM p_expected_updated_at THEN
    RAISE EXCEPTION 'concurrent_modification'
      USING ERRCODE = '40001',
            DETAIL = json_build_object(
              'current_updated_at', v_current_updated_at
            )::text;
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

COMMENT ON FUNCTION public.upsert_legal_page(text, text, text, boolean, timestamptz, uuid) IS 'Create or update a legal page (terms / privacy). Admin-only. service_role only: authenticated callers must go through the upsertLegalPageAction server action, which sanitizes HTML before invoking this RPC with the verified admin id. Rejects p_actor_id from non-service_role callers. p_expected_updated_at is the date of the page that the admin loaded; without it the admin saw no page. A deleted page counts as no page, so it can be written again. Any difference raises 40001, and the lock on the slug makes two first saves wait for each other.';
