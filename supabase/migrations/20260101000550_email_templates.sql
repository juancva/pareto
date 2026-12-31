CREATE TABLE public.email_template_versions (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  template_key text        NOT NULL,
  version      integer     NOT NULL CHECK (version > 0),
  name         text        NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 80),
  subject      text,
  body         jsonb,
  button_label text,
  button_url   text,
  published_at timestamptz NOT NULL DEFAULT now(),
  published_by uuid        REFERENCES public.profiles(id) ON DELETE SET NULL,
  UNIQUE (template_key, version),
  CONSTRAINT email_template_versions_original_or_edited CHECK (
    (subject IS NOT NULL AND body IS NOT NULL)
    OR (subject IS NULL AND body IS NULL AND button_label IS NULL AND button_url IS NULL)
  )
);

CREATE TRIGGER append_only_email_template_versions BEFORE DELETE OR UPDATE ON public.email_template_versions
  FOR EACH ROW EXECUTE FUNCTION private.enforce_append_only();

ALTER TABLE public.email_template_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_template_versions FORCE ROW LEVEL SECURITY;
GRANT SELECT ON public.email_template_versions TO service_role;

CREATE FUNCTION public.get_email_templates()
RETURNS json
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  PERFORM private.require_admin();

  RETURN (
    SELECT COALESCE(json_agg(json_build_object(
      'template_key',      in_use.template_key,
      'version',           in_use.version,
      'name',              in_use.name,
      'subject',           in_use.subject,
      'body',              in_use.body,
      'button_label',      in_use.button_label,
      'button_url',        in_use.button_url,
      'published_at',      in_use.published_at,
      'published_by_name', COALESCE(NULLIF(concat_ws(' ', author.first_name, author.last_name), ''), author.email)
    ) ORDER BY in_use.template_key), '[]'::json)
    FROM (
      SELECT DISTINCT ON (template_key) *
      FROM public.email_template_versions
      ORDER BY template_key, version DESC
    ) in_use
    LEFT JOIN public.profiles author ON author.id = in_use.published_by
  );
END;
$$;
GRANT EXECUTE ON FUNCTION public.get_email_templates() TO authenticated;

CREATE FUNCTION public.save_email_template_version(
  p_template_key text,
  p_expected_version integer,
  p_name text,
  p_content jsonb,
  p_actor_id uuid
)
RETURNS json
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_current integer;
BEGIN
  PERFORM private.assert_internal_role();

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('email_templates:' || p_template_key, 0));
  IF NOT private.is_active_admin(p_actor_id) THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(max(version), 0) INTO v_current
    FROM public.email_template_versions
   WHERE template_key = p_template_key;

  IF v_current IS DISTINCT FROM p_expected_version THEN
    RAISE EXCEPTION 'concurrent_modification' USING ERRCODE = '40001';
  END IF;

  INSERT INTO public.email_template_versions
    (template_key, version, name, subject, body, button_label, button_url, published_by)
  VALUES (
    p_template_key, v_current + 1, btrim(p_name),
    p_content->>'subject', p_content->'body', p_content->>'button_label', p_content->>'button_url',
    p_actor_id
  );

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, after_data)
  VALUES (
    p_actor_id, 'email_template.saved', 'email_template', p_template_key,
    jsonb_build_object('version', v_current + 1)
  );

  RETURN json_build_object('version', v_current + 1);
END;
$$;
GRANT EXECUTE ON FUNCTION public.save_email_template_version(text, integer, text, jsonb, uuid) TO service_role;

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
  PERFORM private.require_admin();

  IF p_cursor IS NOT NULL THEN
    BEGIN
      v_before := convert_from(decode(p_cursor, 'base64'), 'UTF8')::int;
      IF v_before IS NULL THEN
        RAISE EXCEPTION 'Incomplete cursor';
      END IF;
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
GRANT EXECUTE ON FUNCTION public.get_email_template_history(text, text, integer) TO authenticated;

CREATE FUNCTION public.get_email_template_version(p_template_key text, p_version integer)
RETURNS json
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_content json;
BEGIN
  PERFORM private.require_admin();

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
GRANT EXECUTE ON FUNCTION public.get_email_template_version(text, integer) TO authenticated;
