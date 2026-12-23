-- replaces record_consent from 20261222205120_version_published_legal_pages.sql
CREATE OR REPLACE FUNCTION public.record_consent(p_user_id uuid, p_document_type text, p_document_version text, p_ip_address inet DEFAULT NULL::inet, p_user_agent text DEFAULT NULL::text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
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
