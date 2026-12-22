CREATE FUNCTION public.has_visible_text(p_html text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  SELECT pg_catalog.regexp_replace(p_html, '<[^<>]*>|&nbsp;|\s|\u00A0', '', 'g') <> '';
$function$;

REVOKE ALL ON FUNCTION public.has_visible_text(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.has_visible_text(text) TO service_role;

COMMENT ON FUNCTION public.has_visible_text(text) IS 'True when the HTML shows any text. hasVisibleText() in packages/validators applies the same rule before the call.';

UPDATE public.legal_pages
SET is_published = false
WHERE is_published AND deleted_at IS NULL AND NOT public.has_visible_text(content_html);

CREATE FUNCTION public.validate_legal_page_text()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
  IF NOT public.has_visible_text(NEW.content_html) THEN
    RAISE EXCEPTION 'A legal page needs text before it is published'
      USING ERRCODE = '22023';
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.validate_legal_page_text() FROM PUBLIC, anon, authenticated, service_role;

COMMENT ON FUNCTION public.validate_legal_page_text() IS 'Refuses to publish a legal page without visible text.';

CREATE TRIGGER validate_legal_pages_text
  BEFORE INSERT OR UPDATE OF content_html, is_published, deleted_at ON public.legal_pages
  FOR EACH ROW
  WHEN (NEW.is_published AND NEW.deleted_at IS NULL)
  EXECUTE FUNCTION public.validate_legal_page_text();
