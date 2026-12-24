REVOKE SELECT ON public.app_settings, public.legal_pages FROM anon, authenticated;

GRANT SELECT (id, key, value, description, value_type, is_public, created_at, updated_at, deleted_at)
  ON public.app_settings TO anon, authenticated;
GRANT SELECT (id, slug, title, content_html, is_published, published_at, version, created_at, updated_at, deleted_at)
  ON public.legal_pages TO anon, authenticated;
