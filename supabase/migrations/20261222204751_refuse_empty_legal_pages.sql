CREATE FUNCTION public.validate_legal_page_text()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
  IF pg_catalog.regexp_replace(NEW.content_html, '<[^<>]*>|&nbsp;|\s|\u00A0', '', 'g') = '' THEN
    RAISE EXCEPTION 'A legal page needs text before it is published'
      USING ERRCODE = '22023';
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.validate_legal_page_text() FROM PUBLIC, anon, authenticated, service_role;

COMMENT ON FUNCTION public.validate_legal_page_text() IS 'Refuses to publish a legal page without visible text. hasVisibleText() in packages/validators applies the same rule before the call.';

CREATE TRIGGER validate_legal_pages_text
  BEFORE INSERT OR UPDATE OF content_html, is_published, deleted_at ON public.legal_pages
  FOR EACH ROW
  WHEN (NEW.is_published AND NEW.deleted_at IS NULL)
  EXECUTE FUNCTION public.validate_legal_page_text();
