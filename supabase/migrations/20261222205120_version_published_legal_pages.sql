CREATE TABLE public.legal_page_versions (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug         text NOT NULL CHECK (slug IN ('terms', 'privacy')),
  version      integer NOT NULL CHECK (version > 0),
  title        text NOT NULL,
  content_html text NOT NULL,
  published_at timestamptz NOT NULL DEFAULT now(),
  published_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  CONSTRAINT legal_page_versions_slug_version_key UNIQUE (slug, version)
);

ALTER TABLE public.legal_page_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.legal_page_versions FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.legal_page_versions FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.legal_page_versions TO service_role;

COMMENT ON TABLE public.legal_page_versions IS 'Every text of a legal page that was published, append-only. user_consents.document_version names one of these versions. Only the trigger on legal_pages writes here, and no browser role reads it: the public page shows the current text from legal_pages.';

-- replaces enforce_append_only from 20261222173733_let_user_deletion_clear_references.sql
CREATE OR REPLACE FUNCTION public.enforce_append_only()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF current_setting('app.purge_context', true) = 'true'
     AND TG_TABLE_NAME IN (
       'system_logs', 'integration_logs', 'analytics_events', 'email_logs', 'email_events'
     ) THEN
    IF TG_OP = 'DELETE' THEN
      RETURN OLD;
    ELSE
      RETURN NEW;
    END IF;
  END IF;

  IF TG_OP = 'UPDATE' AND public.only_unlinks_deleted_users(
       pg_catalog.to_jsonb(OLD), pg_catalog.to_jsonb(NEW),
       ARRAY['user_id', 'created_by', 'published_by']
     ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Table % is append-only; UPDATE and DELETE are not permitted', TG_TABLE_NAME
    USING ERRCODE = '42501';
END;
$function$;

CREATE TRIGGER append_only_legal_page_versions
  BEFORE DELETE OR UPDATE ON public.legal_page_versions
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_append_only();

ALTER TABLE public.legal_pages ADD COLUMN version integer CHECK (version > 0);

COMMENT ON COLUMN public.legal_pages.version IS 'Latest published version in legal_page_versions. NULL until the page is published for the first time. It stays after the page is unpublished.';

INSERT INTO public.legal_page_versions (slug, version, title, content_html, published_at, published_by)
SELECT slug, 1, title, content_html, GREATEST(published_at, updated_at), updated_by
FROM public.legal_pages
WHERE is_published AND deleted_at IS NULL;

ALTER TABLE public.legal_pages DISABLE TRIGGER set_legal_pages_updated_at;
UPDATE public.legal_pages SET version = 1 WHERE is_published AND deleted_at IS NULL;
ALTER TABLE public.legal_pages ENABLE TRIGGER set_legal_pages_updated_at;

CREATE FUNCTION public.record_legal_page_version()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;

REVOKE ALL ON FUNCTION public.record_legal_page_version() FROM PUBLIC, anon, authenticated, service_role;

COMMENT ON FUNCTION public.record_legal_page_version() IS 'Keeps a copy of a legal page each time it is published with a new title or text, and stores the number of that version on the page. It runs after the write, when the row is locked, so two publications at the same time get two numbers. Its own update names only the version column, so it does not fire the trigger again.';

CREATE TRIGGER record_legal_pages_version
  AFTER INSERT OR UPDATE OF title, content_html, is_published, deleted_at ON public.legal_pages
  FOR EACH ROW
  WHEN (NEW.is_published AND NEW.deleted_at IS NULL)
  EXECUTE FUNCTION public.record_legal_page_version();

-- replaces get_legal_page from 20260612024824_squashed_baseline.sql
CREATE OR REPLACE FUNCTION public.get_legal_page(p_slug text)
 RETURNS json
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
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
$function$;

-- replaces record_consent from 20261222192121_record_consent_from_the_server_only.sql
CREATE OR REPLACE FUNCTION public.record_consent(p_user_id uuid, p_document_type text, p_document_version text, p_ip_address inet DEFAULT NULL::inet, p_user_agent text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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

  INSERT INTO public.user_consents (user_id, document_type, document_version, ip_address, user_agent, created_by)
  VALUES (p_user_id, p_document_type, p_document_version, p_ip_address, p_user_agent, p_user_id);
END;
$function$;

COMMENT ON FUNCTION public.record_consent(uuid, text, text, inet, text) IS 'Records the consent of a user as evidence, only for the version of the legal page that is published now; a publication in progress makes it wait. Only the web server calls it, because it knows the real IP address and which versions the person saw.';

-- replaces check_user_consent from 20260612024824_squashed_baseline.sql
CREATE OR REPLACE FUNCTION public.check_user_consent(p_document_type text, p_document_version text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN
    RAISE EXCEPTION 'Not authenticated'
      USING ERRCODE = '28000';
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.user_consents uc
    JOIN public.legal_page_versions v
      ON v.slug = CASE uc.document_type WHEN 'terms_of_service' THEN 'terms' ELSE 'privacy' END
      AND v.version::text = uc.document_version
    WHERE uc.user_id = (SELECT auth.uid())
      AND uc.document_type = p_document_type
      AND uc.document_version = p_document_version
      AND uc.accepted = true
      AND uc.created_at >= v.published_at
  );
END;
$function$;

COMMENT ON FUNCTION public.check_user_consent(text, text) IS 'Returns true if the current user has accepted the given version of the document. A consent older than that version does not count: its label came from an environment variable and names another text.';
