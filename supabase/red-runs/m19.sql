CREATE OR REPLACE FUNCTION public.record_consent(p_user_id uuid, p_document_type text, p_document_version text, p_ip_address inet DEFAULT NULL::inet, p_user_agent text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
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
GRANT EXECUTE ON FUNCTION public.record_consent(uuid, text, text, inet, text) TO authenticated;
GRANT INSERT ON public.user_consents TO authenticated;
CREATE POLICY users_insert_own_consents ON public.user_consents FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);
