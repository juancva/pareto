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
