-- Purpose: Expose human-readable updater label on legal page admin payloads (join profiles).

CREATE OR REPLACE FUNCTION public.get_all_legal_pages()
RETURNS json
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
DECLARE
  v_uid      uuid;
  v_app_role text;
  v_result   json;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated'
      USING ERRCODE = '28000';
  END IF;

  SELECT app_role INTO v_app_role
    FROM public.profiles
   WHERE id = v_uid
     AND deleted_at IS NULL
     AND is_active = true;

  IF v_app_role IS NULL THEN
    RAISE EXCEPTION 'Account not found or deactivated'
      USING ERRCODE = '28000';
  END IF;

  IF v_app_role <> 'admin' THEN
    RAISE EXCEPTION 'Only admins can view all legal pages'
      USING ERRCODE = '42501';
  END IF;

  SELECT json_agg(
    json_build_object(
      'slug',            lp.slug,
      'title',           lp.title,
      'content_html',    lp.content_html,
      'is_published',    lp.is_published,
      'published_at',    lp.published_at,
      'updated_at',      lp.updated_at,
      'updated_by',      lp.updated_by,
      'updated_by_name', CASE
        WHEN lp.updated_by IS NULL THEN NULL::text
        ELSE COALESCE(
          (
            SELECT COALESCE(
              NULLIF(trim(concat_ws(' ', pr.first_name, pr.last_name)), ''),
              pr.email
            )
            FROM public.profiles pr
            WHERE pr.id = lp.updated_by
              AND pr.deleted_at IS NULL
            LIMIT 1
          ),
          'Unknown user'
        )
      END
    ) ORDER BY lp.slug
  ) INTO v_result
  FROM public.legal_pages lp
  WHERE lp.deleted_at IS NULL;

  RETURN COALESCE(v_result, '[]'::json);
END;
$$;

COMMENT ON FUNCTION public.get_all_legal_pages() IS
  'Return all non-deleted legal pages (including unpublished). Admin-only. Includes updated_by_name from profiles.';

CREATE OR REPLACE FUNCTION public.upsert_legal_page(
  p_slug          text,
  p_title         text,
  p_content_html  text,
  p_is_published  boolean
)
RETURNS json
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
DECLARE
  v_uid           uuid;
  v_app_role      text;
  v_result        json;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated'
      USING ERRCODE = '28000';
  END IF;

  SELECT app_role INTO v_app_role
    FROM public.profiles
   WHERE id = v_uid
     AND deleted_at IS NULL
     AND is_active = true;

  IF v_app_role IS NULL THEN
    RAISE EXCEPTION 'Account not found or deactivated'
      USING ERRCODE = '28000';
  END IF;

  IF v_app_role <> 'admin' THEN
    RAISE EXCEPTION 'Only admins can manage legal pages'
      USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.legal_pages (slug, title, content_html, is_published, published_at, created_by, updated_by)
  VALUES (
    p_slug,
    p_title,
    p_content_html,
    p_is_published,
    CASE WHEN p_is_published THEN now() ELSE NULL END,
    v_uid,
    v_uid
  )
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
    'id',              id,
    'slug',            slug,
    'title',           title,
    'content_html',    content_html,
    'is_published',    is_published,
    'published_at',    published_at,
    'updated_at',      updated_at,
    'updated_by',      updated_by,
    'updated_by_name', CASE
      WHEN updated_by IS NULL THEN NULL::text
      ELSE COALESCE(
        (
          SELECT COALESCE(
            NULLIF(trim(concat_ws(' ', pr.first_name, pr.last_name)), ''),
            pr.email
          )
          FROM public.profiles pr
          WHERE pr.id = updated_by
            AND pr.deleted_at IS NULL
          LIMIT 1
        ),
        'Unknown user'
      )
    END
  ) INTO v_result;

  RETURN v_result;
END;
$$;

COMMENT ON FUNCTION public.upsert_legal_page(text, text, text, boolean) IS
  'Create or update a legal page. Response includes updated_by_name from profiles. Admin-only.';
