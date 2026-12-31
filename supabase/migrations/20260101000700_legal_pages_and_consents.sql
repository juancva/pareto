CREATE FUNCTION public.has_visible_text(p_html text)
RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$
  SELECT pg_catalog.regexp_replace(p_html, '<[^<>]*>|&nbsp;|\s|\u00A0', '', 'g') <> '';
$$;
GRANT EXECUTE ON FUNCTION public.has_visible_text(text) TO service_role;

CREATE TABLE public.legal_pages (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  slug         text        NOT NULL UNIQUE CHECK (slug IN ('terms', 'privacy')),
  title        text        NOT NULL,
  content_html text        NOT NULL DEFAULT '',
  version      integer     CHECK (version > 0),
  is_published boolean     NOT NULL DEFAULT false,
  created_at   timestamptz NOT NULL DEFAULT now(),
  created_by   uuid        REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at   timestamptz NOT NULL DEFAULT now(),
  updated_by   uuid        REFERENCES public.profiles(id) ON DELETE SET NULL,
  deleted_at   timestamptz,
  deleted_by   uuid        REFERENCES public.profiles(id) ON DELETE SET NULL
);

ALTER TABLE public.legal_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.legal_pages FORCE ROW LEVEL SECURITY;
CREATE POLICY legal_pages_select_published ON public.legal_pages FOR SELECT TO anon, authenticated
  USING (is_published = true AND deleted_at IS NULL);
GRANT SELECT (id, slug, title, content_html, version, is_published, created_at, updated_at, deleted_at)
  ON public.legal_pages TO anon, authenticated;
GRANT ALL ON public.legal_pages TO service_role;

CREATE TABLE public.legal_page_versions (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  slug         text        NOT NULL CHECK (slug IN ('terms', 'privacy')),
  version      integer     NOT NULL CHECK (version > 0),
  title        text        NOT NULL,
  content_html text        NOT NULL,
  published_at timestamptz NOT NULL DEFAULT now(),
  published_by uuid        REFERENCES public.profiles(id) ON DELETE SET NULL,
  UNIQUE (slug, version)
);

CREATE TRIGGER append_only_legal_page_versions BEFORE DELETE OR UPDATE ON public.legal_page_versions
  FOR EACH ROW EXECUTE FUNCTION public.enforce_append_only();

ALTER TABLE public.legal_page_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.legal_page_versions FORCE ROW LEVEL SECURITY;
GRANT SELECT ON public.legal_page_versions TO service_role;

CREATE FUNCTION public.validate_legal_page_text()
RETURNS trigger
LANGUAGE plpgsql SET search_path = ''
AS $$
BEGIN
  IF NOT public.has_visible_text(NEW.content_html) THEN
    RAISE EXCEPTION 'A legal page needs text before it is published'
      USING ERRCODE = '22023';
  END IF;

  RETURN NEW;
END;
$$;

CREATE FUNCTION public.record_legal_page_version()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_latest public.legal_page_versions%ROWTYPE;
BEGIN
  SELECT * INTO v_latest
  FROM public.legal_page_versions
  WHERE slug = NEW.slug
  ORDER BY version DESC
  LIMIT 1;

  IF v_latest.title IS DISTINCT FROM NEW.title
     OR v_latest.content_html IS DISTINCT FROM NEW.content_html THEN
    INSERT INTO public.legal_page_versions (slug, version, title, content_html, published_by)
    VALUES (NEW.slug, COALESCE(v_latest.version, 0) + 1, NEW.title, NEW.content_html, NEW.updated_by)
    RETURNING * INTO v_latest;
  END IF;

  UPDATE public.legal_pages
  SET version = v_latest.version
  WHERE id = NEW.id AND version IS DISTINCT FROM v_latest.version;

  RETURN NULL;
END;
$$;

CREATE TRIGGER record_legal_pages_version AFTER INSERT OR UPDATE OF title, content_html, is_published, deleted_at ON public.legal_pages
  FOR EACH ROW WHEN (NEW.is_published AND NEW.deleted_at IS NULL) EXECUTE FUNCTION public.record_legal_page_version();
CREATE TRIGGER set_legal_pages_updated_at BEFORE UPDATE ON public.legal_pages
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER validate_legal_pages_text BEFORE INSERT OR UPDATE OF content_html, is_published, deleted_at ON public.legal_pages
  FOR EACH ROW WHEN (NEW.is_published AND NEW.deleted_at IS NULL) EXECUTE FUNCTION public.validate_legal_page_text();

CREATE FUNCTION public.get_legal_page(p_slug text)
RETURNS json
LANGUAGE plpgsql STABLE SET search_path = ''
AS $$
DECLARE
  v_result json;
BEGIN
  SELECT json_build_object(
    'slug',         lp.slug,
    'title',        lp.title,
    'content_html', lp.content_html,
    'updated_at',   lp.updated_at,
    'version',      lp.version
  ) INTO v_result
  FROM public.legal_pages lp
  WHERE lp.slug = p_slug
    AND lp.is_published = true
    AND lp.deleted_at IS NULL;

  RETURN v_result;
END;
$$;
GRANT EXECUTE ON FUNCTION public.get_legal_page(text) TO anon, authenticated;

CREATE FUNCTION public.get_all_legal_pages()
RETURNS json
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  PERFORM public.require_admin();

  RETURN (
    SELECT COALESCE(json_agg(json_build_object(
      'slug',         slug,
      'title',        title,
      'content_html', content_html,
      'updated_at',   updated_at
    ) ORDER BY slug), '[]'::json)
    FROM public.legal_pages
    WHERE deleted_at IS NULL
  );
END;
$$;
GRANT EXECUTE ON FUNCTION public.get_all_legal_pages() TO authenticated;

CREATE FUNCTION public.upsert_legal_page(
  p_slug text,
  p_title text,
  p_content_html text,
  p_is_published boolean,
  p_expected_updated_at timestamptz DEFAULT NULL,
  p_actor_id uuid DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_result             json;
  v_current_updated_at timestamptz;
BEGIN
  PERFORM public.assert_internal_role();
  IF NOT public.is_active_admin(p_actor_id) THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('legal_pages:' || p_slug, 0));

  SELECT updated_at INTO v_current_updated_at
    FROM public.legal_pages
   WHERE slug = p_slug AND deleted_at IS NULL
   FOR UPDATE;

  IF v_current_updated_at IS DISTINCT FROM p_expected_updated_at THEN
    RAISE EXCEPTION 'concurrent_modification' USING ERRCODE = '40001';
  END IF;

  INSERT INTO public.legal_pages (slug, title, content_html, is_published, created_by, updated_by)
  VALUES (p_slug, p_title, p_content_html, p_is_published, p_actor_id, p_actor_id)
  ON CONFLICT (slug) DO UPDATE SET
    title        = EXCLUDED.title,
    content_html = EXCLUDED.content_html,
    is_published = EXCLUDED.is_published,
    updated_by   = p_actor_id,
    deleted_at   = NULL,
    deleted_by   = NULL
  RETURNING json_build_object(
    'slug',         slug,
    'title',        title,
    'content_html', content_html,
    'updated_at',   updated_at
  ) INTO v_result;

  RETURN v_result;
END;
$$;
GRANT EXECUTE ON FUNCTION public.upsert_legal_page(text, text, text, boolean, timestamptz, uuid) TO service_role;

CREATE TABLE public.user_consents (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid        REFERENCES public.profiles(id) ON DELETE SET NULL,
  slug       text        NOT NULL,
  version    integer     NOT NULL,
  ip_address inet,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, slug, version),
  FOREIGN KEY (slug, version) REFERENCES public.legal_page_versions (slug, version)
);

CREATE TRIGGER append_only_user_consents BEFORE DELETE OR UPDATE ON public.user_consents
  FOR EACH ROW EXECUTE FUNCTION public.enforce_append_only();

ALTER TABLE public.user_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_consents FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON public.user_consents TO service_role;

CREATE FUNCTION public.record_consent(
  p_user_id uuid,
  p_slug text,
  p_version integer,
  p_ip_address inet DEFAULT NULL,
  p_user_agent text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  PERFORM public.assert_internal_role();

  PERFORM 1
  FROM public.legal_pages
  WHERE slug = p_slug AND version = p_version AND is_published AND deleted_at IS NULL
  FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'This is not the version published now' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.user_consents (user_id, slug, version, ip_address, user_agent)
  VALUES (p_user_id, p_slug, p_version, p_ip_address, p_user_agent)
  ON CONFLICT DO NOTHING;
END;
$$;
GRANT EXECUTE ON FUNCTION public.record_consent(uuid, text, integer, inet, text) TO service_role;

CREATE FUNCTION public.check_user_consent(p_slug text, p_version integer)
RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1
    FROM public.user_consents
    WHERE user_id = public.require_active_user() AND slug = p_slug AND version = p_version
  );
END;
$$;
GRANT EXECUTE ON FUNCTION public.check_user_consent(text, integer) TO authenticated;
