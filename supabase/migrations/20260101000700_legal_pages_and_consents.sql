CREATE FUNCTION public.has_visible_text(p_html text)
RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$
  SELECT pg_catalog.regexp_replace(p_html, '<[^<>]*>|&nbsp;|\s|\u00A0', '', 'g') <> '';
$$;
COMMENT ON FUNCTION public.has_visible_text(text) IS 'True when the HTML shows any text. hasVisibleText() in packages/validators applies the same rule before the call.';
GRANT EXECUTE ON FUNCTION public.has_visible_text(text) TO service_role;

CREATE TABLE public.legal_pages (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  slug         text        NOT NULL UNIQUE CHECK (slug IN ('terms', 'privacy')),
  title        text        NOT NULL,
  content_html text        NOT NULL DEFAULT '',
  version      integer     CHECK (version > 0),
  is_published boolean     NOT NULL DEFAULT false,
  published_at timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now(),
  created_by   uuid        REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at   timestamptz NOT NULL DEFAULT now(),
  updated_by   uuid        REFERENCES public.profiles(id) ON DELETE SET NULL,
  deleted_at   timestamptz,
  deleted_by   uuid        REFERENCES public.profiles(id) ON DELETE SET NULL
);
COMMENT ON COLUMN public.legal_pages.version IS 'Latest published version in legal_page_versions. NULL until the page is published for the first time. It stays after the page is unpublished.';

ALTER TABLE public.legal_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.legal_pages FORCE ROW LEVEL SECURITY;
CREATE POLICY legal_pages_select_published ON public.legal_pages FOR SELECT TO anon, authenticated
  USING (is_published = true AND deleted_at IS NULL);
GRANT SELECT (id, slug, title, content_html, version, is_published, published_at, created_at, updated_at, deleted_at)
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
COMMENT ON TABLE public.legal_page_versions IS 'Every text of a legal page that was published, append-only. user_consents.document_version names one of these versions. Only the trigger on legal_pages writes here, and no browser role reads it: the public page shows the current text from legal_pages.';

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
COMMENT ON FUNCTION public.record_legal_page_version() IS 'Keeps a copy of a legal page each time it is published with a new title or text, and stores the number of that version on the page. It runs after the write, when the row is locked, so two publications at the same time get two numbers. Its own update names only the version column, so it does not fire the trigger again.';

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
GRANT EXECUTE ON FUNCTION public.get_legal_page(text) TO PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.get_all_legal_pages()
RETURNS json
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_result json;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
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
GRANT EXECUTE ON FUNCTION public.get_all_legal_pages() TO authenticated, service_role;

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
    RAISE EXCEPTION 'concurrent_modification'
      USING ERRCODE = '40001',
            DETAIL = json_build_object(
              'current_updated_at', v_current_updated_at
            )::text;
  END IF;

  INSERT INTO public.legal_pages (slug, title, content_html, is_published, published_at, created_by, updated_by)
  VALUES (p_slug, p_title, p_content_html, p_is_published,
          CASE WHEN p_is_published THEN now() ELSE NULL END, p_actor_id, p_actor_id)
  ON CONFLICT (slug) DO UPDATE SET
    title        = EXCLUDED.title,
    content_html = EXCLUDED.content_html,
    is_published = EXCLUDED.is_published,
    published_at = CASE
                     WHEN EXCLUDED.is_published AND NOT legal_pages.is_published THEN now()
                     WHEN NOT EXCLUDED.is_published THEN NULL
                     ELSE legal_pages.published_at
                   END,
    updated_by   = p_actor_id,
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
COMMENT ON FUNCTION public.upsert_legal_page(text, text, text, boolean, timestamptz, uuid) IS 'Only the server action upsertLegalPageAction calls it, because it sanitizes the HTML first and passes the verified id of the admin. p_expected_updated_at is the date of the page that the admin loaded; without it the admin saw no page. A deleted page counts as no page, so it can be written again. Any difference raises 40001, and the lock on the slug makes two first saves wait for each other.';
GRANT EXECUTE ON FUNCTION public.upsert_legal_page(text, text, text, boolean, timestamptz, uuid) TO service_role;

CREATE TABLE public.user_consents (
  id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          uuid        REFERENCES public.profiles(id) ON DELETE SET NULL,
  document_type    text        NOT NULL CHECK (document_type IN ('terms_of_service', 'privacy_policy')),
  document_version text        NOT NULL CONSTRAINT document_version_max_length CHECK (length(document_version) <= 50),
  accepted         boolean     NOT NULL DEFAULT true,
  ip_address       inet,
  user_agent       text,
  created_at       timestamptz NOT NULL DEFAULT now(),
  created_by       uuid        REFERENCES public.profiles(id) ON DELETE SET NULL
);

CREATE INDEX idx_user_consents_lookup ON public.user_consents (user_id, document_type, created_at DESC);
CREATE INDEX idx_user_consents_user_id ON public.user_consents (user_id);

CREATE TRIGGER append_only_user_consents BEFORE DELETE OR UPDATE ON public.user_consents
  FOR EACH ROW EXECUTE FUNCTION public.enforce_append_only();

ALTER TABLE public.user_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_consents FORCE ROW LEVEL SECURITY;
CREATE POLICY users_read_own_consents ON public.user_consents FOR SELECT TO authenticated
  USING ((SELECT public.get_my_actor_id()) = user_id);
GRANT SELECT ON public.user_consents TO authenticated;
GRANT ALL ON public.user_consents TO service_role;

CREATE FUNCTION public.record_consent(
  p_user_id uuid,
  p_document_type text,
  p_document_version text,
  p_ip_address inet DEFAULT NULL,
  p_user_agent text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  PERFORM public.assert_internal_role();

  IF p_document_type IS NULL OR p_document_type NOT IN ('terms_of_service', 'privacy_policy') THEN
    RAISE EXCEPTION 'Invalid document_type: must be terms_of_service or privacy_policy'
      USING ERRCODE = '22023';
  END IF;

  IF p_document_version IS NULL OR length(trim(p_document_version)) = 0 THEN
    RAISE EXCEPTION 'document_version must not be empty'
      USING ERRCODE = '22023';
  END IF;

  PERFORM 1
  FROM public.legal_pages lp
  WHERE lp.slug = CASE p_document_type WHEN 'terms_of_service' THEN 'terms' ELSE 'privacy' END
    AND lp.is_published
    AND lp.deleted_at IS NULL
    AND lp.version::text = p_document_version
  FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'document_version is not the version published now'
      USING ERRCODE = '22023';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(pg_catalog.concat_ws(':', 'record_consent', p_user_id, p_document_type), 0)
  );

  IF EXISTS (
    SELECT 1
    FROM public.user_consents uc
    JOIN public.legal_page_versions v
      ON v.slug = CASE p_document_type WHEN 'terms_of_service' THEN 'terms' ELSE 'privacy' END
      AND v.version::text = p_document_version
    WHERE uc.user_id = p_user_id
      AND uc.document_type = p_document_type
      AND uc.document_version = p_document_version
      AND uc.accepted
      AND uc.created_at >= v.published_at
  ) THEN
    RETURN;
  END IF;

  INSERT INTO public.user_consents (user_id, document_type, document_version, ip_address, user_agent, created_by)
  VALUES (p_user_id, p_document_type, p_document_version, p_ip_address, p_user_agent, p_user_id);
END;
$$;
COMMENT ON FUNCTION public.record_consent(uuid, text, text, inet, text) IS 'Records the consent of a user as evidence, once per user and version, and only for the version of the legal page that is published now; a publication in progress makes it wait. A repeated call keeps the first row that check_user_consent counts and writes nothing, so nobody can fill this permanent table. Only the web server calls it, because it knows the real IP address and which versions the person saw.';
GRANT EXECUTE ON FUNCTION public.record_consent(uuid, text, text, inet, text) TO service_role;

CREATE FUNCTION public.check_user_consent(p_document_type text, p_document_version text)
RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF (SELECT public.get_my_actor_id()) IS NULL THEN
    RAISE EXCEPTION 'Not authenticated'
      USING ERRCODE = '28000';
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.user_consents uc
    JOIN public.legal_page_versions v
      ON v.slug = CASE uc.document_type WHEN 'terms_of_service' THEN 'terms' ELSE 'privacy' END
      AND v.version::text = uc.document_version
    WHERE uc.user_id = (SELECT public.get_my_actor_id())
      AND uc.document_type = p_document_type
      AND uc.document_version = p_document_version
      AND uc.accepted = true
      AND uc.created_at >= v.published_at
  );
END;
$$;
COMMENT ON FUNCTION public.check_user_consent(text, text) IS 'A consent older than the publication of that version does not count: its label names another text.';
GRANT EXECUTE ON FUNCTION public.check_user_consent(text, text) TO authenticated, service_role;
