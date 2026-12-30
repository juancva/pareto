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
COMMENT ON TABLE public.email_template_versions IS 'Every save of an email, append-only. The highest version of a template_key is in use. No row, or a version without content, means the original text, which lives in supabase/functions/_shared/emails/catalog.ts. Only save_email_template_version() writes here, and no browser role reads it.';

CREATE TRIGGER append_only_email_template_versions BEFORE DELETE OR UPDATE ON public.email_template_versions
  FOR EACH ROW EXECUTE FUNCTION public.enforce_append_only();

ALTER TABLE public.email_template_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_template_versions FORCE ROW LEVEL SECURITY;
GRANT SELECT ON public.email_template_versions TO service_role;

CREATE FUNCTION public.get_email_templates()
RETURNS json
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  PERFORM public.require_admin();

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
COMMENT ON FUNCTION public.get_email_templates() IS 'The version in use of each email that was ever saved. An email without a row uses its original.';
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
  PERFORM public.assert_internal_role();
  IF NOT public.is_active_admin(p_actor_id) THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('email_templates:' || p_template_key, 0));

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
COMMENT ON FUNCTION public.save_email_template_version(text, integer, text, jsonb, uuid) IS 'Only the Edge Function email-templates calls it, because it validates the content first and passes the verified id of the admin. p_expected_version is the version that the admin opened, 0 when it was the original; any other raises 40001. p_content is NULL when the text equals the original, so a later fix in code reaches that email.';
GRANT EXECUTE ON FUNCTION public.save_email_template_version(text, integer, text, jsonb, uuid) TO service_role;

CREATE FUNCTION public.who_hears_about_email_template_versions(p_changed public.email_template_versions[])
RETURNS TABLE(person_id uuid, is_public boolean)
LANGUAGE sql STABLE SET search_path = ''
AS $$
  SELECT id, false FROM public.active_admin_ids() id;
$$;
COMMENT ON FUNCTION public.who_hears_about_email_template_versions(public.email_template_versions[]) IS 'App Admins.';

CREATE TRIGGER announce_insert AFTER INSERT ON public.email_template_versions
  REFERENCING NEW TABLE AS after_change FOR EACH STATEMENT EXECUTE FUNCTION public.announce_change();
CREATE TRIGGER announce_update AFTER UPDATE ON public.email_template_versions
  REFERENCING OLD TABLE AS before_change NEW TABLE AS after_change FOR EACH STATEMENT EXECUTE FUNCTION public.announce_change();
CREATE TRIGGER announce_delete AFTER DELETE ON public.email_template_versions
  REFERENCING OLD TABLE AS before_change FOR EACH STATEMENT EXECUTE FUNCTION public.announce_change();
