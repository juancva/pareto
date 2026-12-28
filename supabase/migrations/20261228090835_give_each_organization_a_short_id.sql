CREATE TABLE identity_private.issued_public_ids (public_id text PRIMARY KEY);
ALTER TABLE identity_private.issued_public_ids ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity_private.issued_public_ids FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE identity_private.issued_public_ids FROM PUBLIC, anon, authenticated, service_role;
COMMENT ON TABLE identity_private.issued_public_ids IS
  'Every short ID ever given out. A row stays after its User or Organization is erased, so nobody receives the ID again. It has no other column on purpose: it must not say whose the ID was, nor when or by whom it was made.';

CREATE FUNCTION identity_private.new_public_id(p_type text)
RETURNS text
LANGUAGE plpgsql
VOLATILE
SET search_path TO ''
AS $$
DECLARE
  c_alphabet constant text := '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  c_unbiased constant int := 232;
  v_bytes bytea;
  v_random text := '';
BEGIN
  WHILE length(v_random) < 16 LOOP
    BEGIN
      v_bytes := extensions.gen_random_bytes(24);
    EXCEPTION WHEN undefined_function OR invalid_schema_name OR external_routine_invocation_exception OR internal_error THEN
      RAISE EXCEPTION 'The random generator is not available' USING ERRCODE = 'PID01';
    END;
    SELECT v_random || COALESCE(string_agg(substr(c_alphabet, byte % 58 + 1, 1), '' ORDER BY position), '')
    INTO v_random
    FROM generate_series(0, 23) position
    CROSS JOIN LATERAL get_byte(v_bytes, position) byte
    WHERE byte < c_unbiased;
  END LOOP;
  RETURN p_type || '_' || left(v_random, 16);
END;
$$;

CREATE FUNCTION identity_private.issue_public_id(p_type text)
RETURNS text
LANGUAGE plpgsql
VOLATILE
SET search_path TO ''
AS $$
DECLARE
  v_public_id text;
BEGIN
  IF EXISTS (
    SELECT FROM public.app_settings
    WHERE key = 'public_id_generation' AND value = 'false'::jsonb AND deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'The operator turned the generation of short IDs off' USING ERRCODE = 'PID02';
  END IF;

  FOR attempt IN 1..5 LOOP
    v_public_id := identity_private.new_public_id(p_type);
    INSERT INTO identity_private.issued_public_ids (public_id) VALUES (v_public_id) ON CONFLICT DO NOTHING;
    IF FOUND THEN
      RETURN v_public_id;
    END IF;
  END LOOP;
  RAISE EXCEPTION 'Five short IDs in a row were already taken' USING ERRCODE = 'PID03';
END;
$$;

CREATE FUNCTION identity_private.set_public_id()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_problem text;
BEGIN
  IF NEW.public_id IS NOT NULL THEN
    RAISE EXCEPTION 'The database chooses the short ID' USING ERRCODE = '42501';
  END IF;

  BEGIN
    NEW.public_id := identity_private.issue_public_id(TG_ARGV[0]);
  EXCEPTION
    WHEN SQLSTATE 'PID01' THEN v_problem := 'generator_unavailable';
    WHEN SQLSTATE 'PID02' THEN NULL;
    WHEN SQLSTATE 'PID03' THEN v_problem := 'five_collisions';
  END;

  IF v_problem IS NOT NULL THEN
    BEGIN
      INSERT INTO public.system_logs (level, source, message, context)
      VALUES (
        'error', 'trigger.set_public_id', 'A row was saved without its short ID and waits for repair',
        jsonb_build_object('type', TG_ARGV[0], 'reason', v_problem)
      );
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'set_public_id could not log a failure: %', SQLSTATE;
    END;
  END IF;
  RETURN NEW;
END;
$$;

CREATE FUNCTION identity_private.enforce_public_id()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $$
BEGIN
  IF OLD.public_id IS NOT NULL
     OR current_user <> (SELECT pg_get_userbyid(relowner) FROM pg_class WHERE oid = TG_RELID) THEN
    RAISE EXCEPTION 'A short ID never changes' USING ERRCODE = '42501';
  END IF;
  IF to_jsonb(NEW) - 'public_id' <> to_jsonb(OLD) - 'public_id' THEN
    RAISE EXCEPTION 'Filling the short ID changes nothing else' USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END;
$$;

CREATE FUNCTION identity_private.set_public_id_generation(p_enabled boolean)
RETURNS void
LANGUAGE plpgsql
SET search_path TO ''
AS $$
BEGIN
  IF p_enabled IS NULL THEN
    RAISE EXCEPTION 'Say true or false' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.app_settings (key, value, value_type, description, is_public)
  VALUES (
    'public_id_generation', to_jsonb(p_enabled), 'boolean',
    'Whether new Users and Organizations receive a short ID. Only identity_private.set_public_id_generation changes it.',
    false
  )
  ON CONFLICT (key) DO UPDATE
  SET value = EXCLUDED.value, value_type = EXCLUDED.value_type, description = EXCLUDED.description,
      is_public = false, deleted_at = NULL, deleted_by = NULL;
END;
$$;

ALTER TABLE public.organizations ADD COLUMN public_id text;
ALTER TABLE public.organizations ADD CONSTRAINT organizations_public_id_format CHECK (
  public_id ~ '^org_[123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz]{16}$'
) NOT VALID;
ALTER TABLE public.organizations VALIDATE CONSTRAINT organizations_public_id_format;
CREATE UNIQUE INDEX organizations_public_id_key ON public.organizations (public_id);

CREATE TRIGGER set_public_id BEFORE INSERT ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION identity_private.set_public_id('org');
CREATE TRIGGER enforce_public_id BEFORE UPDATE ON public.organizations
  FOR EACH ROW WHEN (NEW.public_id IS DISTINCT FROM OLD.public_id)
  EXECUTE FUNCTION identity_private.enforce_public_id();

DROP TRIGGER set_updated_at ON public.organizations;
CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.organizations
  FOR EACH ROW WHEN (NEW.public_id IS NOT DISTINCT FROM OLD.public_id)
  EXECUTE FUNCTION public.set_updated_at();

-- replaces announce_change from 20261228032300_tell_the_right_people_about_each_change.sql
CREATE OR REPLACE FUNCTION public.announce_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  c_event   constant text := 'table_changed';
  v_id      text := gen_random_uuid();
  v_topics  text[];
  v_unsent  int;
  v_problem text;
BEGIN
  BEGIN
    EXECUTE format(
      'SELECT array_agg(DISTINCT CASE WHEN hears.is_public THEN ''public'' ELSE ''user:'' || hears.person_id || '':profile'' END)
       FROM (SELECT array_agg(ROW(rows.*)::public.%1$I) AS list FROM (%2$s) rows) changed
       CROSS JOIN LATERAL public.%3$I(changed.list) hears
       WHERE changed.list IS NOT NULL AND (hears.is_public OR hears.person_id IS NOT NULL)',
      TG_TABLE_NAME,
      CASE TG_OP
        WHEN 'INSERT' THEN 'SELECT * FROM after_change'
        WHEN 'DELETE' THEN 'SELECT * FROM before_change'
        ELSE CASE WHEN TG_NARGS = 0
          THEN 'SELECT * FROM before_change UNION ALL SELECT * FROM after_change'
          ELSE format(
            'SELECT side.* FROM before_change b JOIN after_change a ON a.id = b.id AND a.%1$I IS NOT DISTINCT FROM b.%1$I
             CROSS JOIN LATERAL (SELECT b.* UNION ALL SELECT a.*) side',
            TG_ARGV[0]
          )
        END
      END,
      'who_hears_about_' || TG_TABLE_NAME
    ) INTO v_topics;

    PERFORM realtime.send(jsonb_build_object('table', TG_TABLE_NAME, 'id', v_id), c_event, topic, true)
    FROM unnest(v_topics) topic;

    SELECT count(*) INTO v_unsent
    FROM unnest(v_topics) expected
    WHERE NOT EXISTS (
      SELECT FROM realtime.messages m
      WHERE m.topic = expected AND m.extension = 'broadcast' AND m.private
        AND m.inserted_at >= timezone('utc', now()) AND m.payload->>'id' = v_id
    );
    IF v_unsent > 0 THEN
      v_problem := format('realtime.send dropped %s of %s notices', v_unsent, cardinality(v_topics));
    END IF;
  EXCEPTION WHEN OTHERS THEN
    v_problem := SQLSTATE || ' ' || SQLERRM;
  END;

  IF v_problem IS NOT NULL THEN
    BEGIN
      INSERT INTO public.system_logs (level, source, message, context)
      VALUES (
        'error', 'trigger.announce_change', 'A change was saved without telling everyone who sees it',
        jsonb_build_object('table', TG_TABLE_NAME, 'operation', TG_OP, 'error', v_problem)
      );
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'announce_change could not log a failure on %: %', TG_TABLE_NAME, SQLSTATE;
    END;
  END IF;

  RETURN NULL;
END;
$function$;

COMMENT ON FUNCTION public.announce_change() IS 'The only sender of change notices. Asks who_hears_about_<table>() over the rows before and after a statement and sends each person, or the topic public, one notice with the table name. It has no list of columns, so a new one is announced too, except the one that the trigger names in its argument: a row that changed that column is not announced. A failure is written to system_logs and never cancels the save; it writes there directly because log_event() refuses a signed-in user, also from a trigger. realtime.send() hides its own errors, so the messages are counted: by the id of this announcement, and from the start of the transaction because a version of Realtime may stamp them with it. extension and private make the count use the index of realtime.messages. Topic ACL: "Profile topic owner only" and "Public topic everyone".';

DROP TRIGGER announce_update ON public.organizations;
CREATE TRIGGER announce_update AFTER UPDATE ON public.organizations
  REFERENCING OLD TABLE AS before_change NEW TABLE AS after_change
  FOR EACH STATEMENT EXECUTE FUNCTION public.announce_change('public_id');

CREATE FUNCTION identity_private.fill_organization_public_ids(p_batch int DEFAULT 500)
RETURNS int
LANGUAGE plpgsql
SET search_path TO ''
AS $$
DECLARE
  v_filled int;
BEGIN
  UPDATE public.organizations o
  SET public_id = identity_private.issue_public_id('org')
  FROM (
    SELECT id FROM public.organizations WHERE public_id IS NULL LIMIT p_batch FOR UPDATE SKIP LOCKED
  ) batch
  WHERE o.id = batch.id;
  GET DIAGNOSTICS v_filled = ROW_COUNT;
  RETURN v_filled;
END;
$$;

REVOKE ALL ON FUNCTION
  identity_private.new_public_id(text),
  identity_private.issue_public_id(text),
  identity_private.set_public_id(),
  identity_private.enforce_public_id(),
  identity_private.set_public_id_generation(boolean),
  identity_private.fill_organization_public_ids(int)
FROM PUBLIC, anon, authenticated, service_role;

-- replaces get_my_organizations from 20261224000925_list_my_organizations_live.sql
CREATE OR REPLACE FUNCTION public.get_my_organizations()
 RETURNS json
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT COALESCE(
    json_agg(
      json_build_object('id', o.id, 'public_id', o.public_id, 'name', o.name, 'org_role', mine.org_role)
      ORDER BY lower(o.name), o.id
    ),
    '[]'::json
  )
  FROM public.my_memberships() mine
  JOIN public.organizations o ON o.id = mine.organization_id;
$function$;

CREATE FUNCTION public.find_my_organization(p_id uuid DEFAULT NULL, p_public_id text DEFAULT NULL)
 RETURNS json
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT json_build_object('id', o.id, 'public_id', o.public_id)
  FROM public.organizations o
  WHERE num_nonnulls(p_id, p_public_id) = 1
    AND o.id = COALESCE(p_id, (SELECT named.id FROM public.organizations named WHERE named.public_id = p_public_id))
    AND o.id IN (SELECT mine.organization_id FROM public.my_memberships() mine);
$function$;
REVOKE EXECUTE ON FUNCTION public.find_my_organization(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.find_my_organization(uuid, text) TO authenticated;
