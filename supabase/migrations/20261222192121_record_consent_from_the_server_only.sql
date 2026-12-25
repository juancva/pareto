DROP FUNCTION public.record_consent(text, text, inet, text);

-- replaces record_consent from 20261222173735_block_writes_from_deactivated_users.sql
CREATE FUNCTION public.record_consent(p_user_id uuid, p_document_type text, p_document_version text, p_ip_address inet DEFAULT NULL::inet, p_user_agent text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  PERFORM public.assert_internal_role();

  IF p_document_type NOT IN ('terms_of_service', 'privacy_policy') THEN
    RAISE EXCEPTION 'Invalid document_type: must be terms_of_service or privacy_policy'
      USING ERRCODE = '22023';
  END IF;

  IF p_document_version IS NULL OR length(trim(p_document_version)) = 0 THEN
    RAISE EXCEPTION 'document_version must not be empty'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.user_consents (user_id, document_type, document_version, ip_address, user_agent, created_by)
  VALUES (p_user_id, p_document_type, p_document_version, p_ip_address, p_user_agent, p_user_id);
END;
$function$;

REVOKE ALL ON FUNCTION public.record_consent(uuid, text, text, inet, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_consent(uuid, text, text, inet, text) TO service_role;

COMMENT ON FUNCTION public.record_consent(uuid, text, text, inet, text) IS 'Records the consent of a user as evidence. Only the web server calls it, because it knows the real IP address and which document versions were published.';
