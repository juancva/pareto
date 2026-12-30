CREATE FUNCTION public.get_email_template_history(
  p_template_key text,
  p_cursor text DEFAULT NULL,
  p_page_size integer DEFAULT 20
)
RETURNS json
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_page_size int := GREATEST(LEAST(p_page_size, 100), 1);
  v_before    int;
BEGIN
  PERFORM public.require_admin();

  IF p_cursor IS NOT NULL THEN
    BEGIN
      v_before := convert_from(decode(p_cursor, 'base64'), 'UTF8')::int;
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION 'Invalid cursor' USING ERRCODE = '22023';
    END;
  END IF;

  RETURN (
    WITH with_one_more AS (
      SELECT version, subject IS NULL AS is_original, published_at, published_by
      FROM public.email_template_versions
      WHERE template_key = p_template_key AND (v_before IS NULL OR version < v_before)
      ORDER BY version DESC
      LIMIT v_page_size + 1
    ),
    page AS (
      SELECT * FROM with_one_more ORDER BY version DESC LIMIT v_page_size
    ),
    more AS (
      SELECT count(*) > v_page_size AS has_more FROM with_one_more
    )
    SELECT json_build_object(
      'data', COALESCE((
        SELECT json_agg(json_build_object(
          'version',           page.version,
          'is_original',       page.is_original,
          'published_at',      page.published_at,
          'published_by_name', COALESCE(NULLIF(concat_ws(' ', author.first_name, author.last_name), ''), author.email)
        ) ORDER BY page.version DESC)
        FROM page LEFT JOIN public.profiles author ON author.id = page.published_by
      ), '[]'::json),
      'has_more', has_more,
      'next_cursor', CASE WHEN has_more THEN (
        SELECT encode(convert_to(min(version)::text, 'UTF8'), 'base64') FROM page
      ) END
    )
    FROM more
  );
END;
$$;
COMMENT ON FUNCTION public.get_email_template_history(text, text, integer) IS 'The versions of an email, newest first, without their text: get_email_template_version() returns the text of one. The original is not a row, because it lives in code. is_original marks a version that was saved with the original text.';
GRANT EXECUTE ON FUNCTION public.get_email_template_history(text, text, integer) TO authenticated;

CREATE FUNCTION public.get_email_template_version(p_template_key text, p_version integer)
RETURNS json
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_content json;
BEGIN
  PERFORM public.require_admin();

  SELECT json_build_object(
    'subject',      subject,
    'body',         body,
    'button_label', button_label,
    'button_url',   button_url
  ) INTO v_content
  FROM public.email_template_versions
  WHERE template_key = p_template_key AND version = p_version;

  IF v_content IS NULL THEN
    RAISE EXCEPTION 'Version not found' USING ERRCODE = 'P0002';
  END IF;
  RETURN v_content;
END;
$$;
COMMENT ON FUNCTION public.get_email_template_version(text, integer) IS 'The text of one version. Every field is null when it stands for the original.';
GRANT EXECUTE ON FUNCTION public.get_email_template_version(text, integer) TO authenticated;
