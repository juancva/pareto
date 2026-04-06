-- Purpose: Add legal_pages table with RPCs for public reading and admin management.
-- Phase 20B: Legal Pages (Terms of Service, Privacy Policy).

-- ============================================================
-- 1. Table: legal_pages
-- ============================================================
CREATE TABLE public.legal_pages (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  slug          text        NOT NULL UNIQUE CHECK (slug IN ('terms', 'privacy')),
  title         text        NOT NULL,
  content_html  text        NOT NULL DEFAULT '',
  is_published  boolean     NOT NULL DEFAULT false,
  published_at  timestamptz,

  -- audit fields
  created_at    timestamptz NOT NULL DEFAULT now(),
  created_by    uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at    timestamptz NOT NULL DEFAULT now(),
  updated_by    uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
  deleted_at    timestamptz,
  deleted_by    uuid        REFERENCES auth.users(id) ON DELETE SET NULL
);

COMMENT ON TABLE public.legal_pages IS
  'Legal content pages (terms of service, privacy policy). Managed by admins, publicly readable when published.';

-- ============================================================
-- 2. Audit trigger (reuses existing set_updated_at function)
-- ============================================================
CREATE TRIGGER set_legal_pages_updated_at
  BEFORE UPDATE ON public.legal_pages
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================
-- 3. RLS
-- ============================================================
ALTER TABLE public.legal_pages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "legal_pages_select_published"
  ON public.legal_pages
  FOR SELECT
  TO anon, authenticated
  USING (is_published = true AND deleted_at IS NULL);

-- No INSERT/UPDATE/DELETE policies: mutations go through SECURITY DEFINER RPCs.

-- ============================================================
-- 4. RPC: get_legal_page (public, no auth required)
-- ============================================================
CREATE OR REPLACE FUNCTION public.get_legal_page(p_slug text)
RETURNS json
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_result json;
BEGIN
  SELECT json_build_object(
    'slug',         lp.slug,
    'title',        lp.title,
    'content_html', lp.content_html,
    'updated_at',   lp.updated_at
  ) INTO v_result
  FROM public.legal_pages lp
  WHERE lp.slug = p_slug
    AND lp.is_published = true
    AND lp.deleted_at IS NULL;

  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_legal_page(text) TO anon, authenticated;

COMMENT ON FUNCTION public.get_legal_page(text) IS
  'Return a single published legal page by slug. Public access.';

-- ============================================================
-- 5. RPC: get_all_legal_pages (admin-only)
-- ============================================================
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
  -- Auth check
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated'
      USING ERRCODE = '28000';
  END IF;

  -- Admin check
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

  -- Return all non-deleted pages (including unpublished)
  SELECT json_agg(
    json_build_object(
      'slug',         lp.slug,
      'title',        lp.title,
      'content_html', lp.content_html,
      'is_published', lp.is_published,
      'published_at', lp.published_at,
      'updated_at',   lp.updated_at,
      'updated_by',   lp.updated_by
    ) ORDER BY lp.slug
  ) INTO v_result
  FROM public.legal_pages lp
  WHERE lp.deleted_at IS NULL;

  RETURN COALESCE(v_result, '[]'::json);
END;
$$;

REVOKE ALL ON FUNCTION public.get_all_legal_pages() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_all_legal_pages() TO authenticated;

COMMENT ON FUNCTION public.get_all_legal_pages() IS
  'Return all non-deleted legal pages (including unpublished). Admin-only.';

-- ============================================================
-- 6. RPC: upsert_legal_page (admin-only)
-- ============================================================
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
  -- Auth check
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated'
      USING ERRCODE = '28000';
  END IF;

  -- Admin check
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

  -- Upsert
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
    'id',           id,
    'slug',         slug,
    'title',        title,
    'content_html', content_html,
    'is_published', is_published,
    'published_at', published_at,
    'updated_at',   updated_at,
    'updated_by',   updated_by
  ) INTO v_result;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.upsert_legal_page(text, text, text, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.upsert_legal_page(text, text, text, boolean) TO authenticated;

COMMENT ON FUNCTION public.upsert_legal_page(text, text, text, boolean) IS
  'Create or update a legal page. Sets published_at on publish transition. Admin-only.';

-- ============================================================
-- 7. Seed data
-- ============================================================
INSERT INTO public.legal_pages (slug, title, content_html, is_published)
VALUES
  ('terms',   'Terms of Service', '<h2>Terms of Service</h2><p>Update this page with your terms of service.</p>',  false),
  ('privacy', 'Privacy Policy',   '<h2>Privacy Policy</h2><p>Update this page with your privacy policy.</p>',      false);
