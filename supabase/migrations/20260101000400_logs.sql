CREATE FUNCTION public.enforce_append_only()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'DELETE' AND current_setting('app.purge_context', true) = 'true'
     AND TG_TABLE_NAME IN ('system_logs', 'email_logs', 'email_events') THEN
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE' AND TG_TABLE_NAME <> 'audit_logs' AND public.only_unlinks_deleted_users(
       pg_catalog.to_jsonb(OLD), pg_catalog.to_jsonb(NEW),
       ARRAY['user_id', 'published_by']
     ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Table % is append-only; UPDATE and DELETE are not permitted', TG_TABLE_NAME
    USING ERRCODE = '42501';
END;
$$;
COMMENT ON FUNCTION public.enforce_append_only() IS 'Raises on UPDATE and DELETE, so rows of logs and evidence never change. Two exceptions: a purge function sets app.purge_context for its transaction and deletes expired rows of the tables listed here, and the deletion of a user clears the columns that reference it.';
GRANT EXECUTE ON FUNCTION public.enforce_append_only() TO service_role;

CREATE TABLE public.system_logs (
  id         bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  level      text        NOT NULL CHECK (level IN ('error', 'warn', 'info', 'debug')),
  source     text        NOT NULL,
  message    text        NOT NULL,
  context    jsonb       NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_system_logs_created_at ON public.system_logs (created_at);

CREATE TRIGGER append_only_system_logs BEFORE DELETE OR UPDATE ON public.system_logs
  FOR EACH ROW EXECUTE FUNCTION public.enforce_append_only();

ALTER TABLE public.system_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_logs FORCE ROW LEVEL SECURITY;
CREATE POLICY system_logs_select_admin ON public.system_logs FOR SELECT TO authenticated
  USING ((SELECT public.is_admin()));
GRANT SELECT ON public.system_logs TO authenticated;
GRANT SELECT, INSERT ON public.system_logs TO service_role;

CREATE FUNCTION public.log_event(p_level text, p_source text, p_message text, p_context jsonb DEFAULT '{}')
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  PERFORM public.assert_internal_role(p_allow_direct => true);

  IF p_level NOT IN ('info', 'warn', 'error', 'debug') THEN
    RAISE EXCEPTION 'Invalid log level: %', p_level
      USING ERRCODE = '22023';
  END IF;

  IF p_source IS NULL OR TRIM(p_source) = '' THEN
    RAISE EXCEPTION 'source is required'
      USING ERRCODE = '22023';
  END IF;

  IF p_message IS NULL OR TRIM(p_message) = '' THEN
    RAISE EXCEPTION 'message is required'
      USING ERRCODE = '22023';
  END IF;

  IF length(p_message) > 4096 THEN
    p_message := left(p_message, 4096);
  END IF;

  IF pg_column_size(p_context) > 65536 THEN
    RAISE EXCEPTION 'context payload exceeds 64KB limit'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.system_logs (level, source, message, context)
  VALUES (p_level, p_source, p_message, p_context);
END;
$$;
GRANT EXECUTE ON FUNCTION public.log_event(text, text, text, jsonb) TO service_role;

CREATE FUNCTION public.purge_system_logs()
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_deleted integer;
BEGIN
  PERFORM public.assert_internal_role(true);
  PERFORM set_config('app.purge_context', 'true', true);
  DELETE FROM public.system_logs WHERE created_at < now() - interval '90 days';
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;
GRANT EXECUTE ON FUNCTION public.purge_system_logs() TO service_role;

CREATE TABLE public.audit_logs (
  id             uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        uuid,
  user_public_id text,
  action         text        NOT NULL,
  entity_type    text,
  entity_id      text,
  before_data    jsonb,
  after_data     jsonb,
  ip_address     text,
  created_at     timestamptz NOT NULL DEFAULT now()
);
COMMENT ON COLUMN public.audit_logs.user_id IS 'Who acted. No foreign key on purpose: the id stays after that user is deleted.';
COMMENT ON COLUMN public.audit_logs.user_public_id IS 'The public ID of who acted. It is copied here because it must stay after that user is deleted.';

CREATE INDEX idx_audit_logs_created_at_id ON public.audit_logs (created_at DESC, id DESC);
CREATE INDEX idx_audit_logs_entity ON public.audit_logs (entity_type, entity_id);
CREATE INDEX idx_audit_logs_user_id_created_at ON public.audit_logs (user_id, created_at);
CREATE INDEX idx_audit_logs_user_public_id_created_at ON public.audit_logs (user_public_id, created_at);
CREATE INDEX idx_audit_logs_action_trgm ON public.audit_logs USING gin (public.immutable_unaccent(action) extensions.gin_trgm_ops);
CREATE INDEX idx_audit_logs_entity_id_trgm ON public.audit_logs USING gin (public.immutable_unaccent(entity_id) extensions.gin_trgm_ops);
CREATE INDEX idx_audit_logs_entity_type_trgm ON public.audit_logs USING gin (public.immutable_unaccent(entity_type) extensions.gin_trgm_ops);

CREATE FUNCTION public.set_audit_public_ids()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_entity_id uuid := CASE WHEN pg_input_is_valid(NEW.entity_id, 'uuid') THEN NEW.entity_id::uuid END;
BEGIN
  NEW.user_public_id := (SELECT public_id FROM public.profiles WHERE id = NEW.user_id);
  NEW.entity_id := COALESCE(
    CASE NEW.entity_type
      WHEN 'user' THEN (SELECT public_id FROM public.profiles WHERE id = v_entity_id)
      WHEN 'organization' THEN (SELECT public_id FROM public.organizations WHERE id = v_entity_id)
    END,
    NEW.entity_id
  );
  RETURN NEW;
END;
$$;
COMMENT ON FUNCTION public.set_audit_public_ids() IS 'Writes who acted, and the user or organization acted on, with their public IDs. Every writer passes the internal ID.';

CREATE TRIGGER append_only_audit_logs BEFORE DELETE OR UPDATE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.enforce_append_only();
CREATE TRIGGER set_public_ids BEFORE INSERT ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.set_audit_public_ids();

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs FORCE ROW LEVEL SECURITY;
CREATE POLICY audit_logs_select_admin ON public.audit_logs FOR SELECT TO authenticated
  USING ((SELECT public.is_admin()));
GRANT SELECT ON public.audit_logs TO authenticated;
GRANT SELECT, INSERT ON public.audit_logs TO service_role;

CREATE FUNCTION public.log_audit_event(
  p_user_id uuid,
  p_action text,
  p_entity_type text DEFAULT NULL,
  p_entity_id text DEFAULT NULL,
  p_before_data jsonb DEFAULT NULL,
  p_after_data jsonb DEFAULT NULL,
  p_ip_address text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  PERFORM public.assert_internal_role(p_allow_direct => true);

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, before_data, after_data, ip_address)
  VALUES (p_user_id, p_action, p_entity_type, p_entity_id, p_before_data, p_after_data, p_ip_address);
END;
$$;
GRANT EXECUTE ON FUNCTION public.log_audit_event(uuid, text, text, text, jsonb, jsonb, text) TO service_role;

CREATE FUNCTION public.get_admin_audit_logs(
  p_cursor text DEFAULT NULL,
  p_page_size integer DEFAULT 20,
  p_search text DEFAULT NULL,
  p_action text DEFAULT NULL,
  p_entity_type text DEFAULT NULL,
  p_date_from timestamptz DEFAULT NULL,
  p_date_to timestamptz DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_page_size   int := GREATEST(LEAST(p_page_size, 100), 1);
  v_pattern     text := public.search_pattern(p_search);
  v_people      uuid[];
  v_cursor_ts   timestamptz;
  v_cursor_id   uuid;
  v_logs        json;
  v_has_more    boolean;
  v_next_cursor text;
  v_total_count int;
BEGIN
  PERFORM public.require_admin();

  IF p_cursor IS NOT NULL THEN
    BEGIN
      SELECT created_at, id INTO v_cursor_ts, v_cursor_id
      FROM json_to_record(convert_from(decode(p_cursor, 'base64'), 'UTF8')::json)
        AS last_seen(created_at timestamptz, id uuid);
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION 'Invalid cursor' USING ERRCODE = '22023';
    END;
  END IF;

  IF v_pattern IS NOT NULL THEN
    v_people := ARRAY(
      SELECT p.id
      FROM public.profiles p
      WHERE public.immutable_unaccent(p.first_name) ILIKE v_pattern
         OR public.immutable_unaccent(p.last_name) ILIKE v_pattern
         OR public.immutable_unaccent(p.email) ILIKE v_pattern
    );
  ELSIF num_nonnulls(p_cursor, p_action, p_entity_type, p_date_from, p_date_to) = 0 THEN
    SELECT NULLIF(reltuples, -1)::int INTO v_total_count
    FROM pg_catalog.pg_class WHERE oid = 'public.audit_logs'::regclass;
  END IF;

  WITH matching AS NOT MATERIALIZED (
    SELECT al.*
    FROM public.audit_logs al
    WHERE (
        v_pattern IS NULL
        OR public.immutable_unaccent(al.action) ILIKE v_pattern
        OR public.immutable_unaccent(al.entity_type) ILIKE v_pattern
        OR public.immutable_unaccent(al.entity_id) ILIKE v_pattern
        OR al.user_public_id = TRIM(p_search)
        OR al.user_id = ANY (v_people)
      )
      AND (p_action IS NULL OR al.action = p_action)
      AND (p_entity_type IS NULL OR al.entity_type = p_entity_type)
      AND (p_date_from IS NULL OR al.created_at >= p_date_from)
      AND (p_date_to IS NULL OR al.created_at < p_date_to)
  ),
  with_one_more AS (
    SELECT * FROM matching m
    WHERE p_cursor IS NULL OR (m.created_at, m.id) < (v_cursor_ts, v_cursor_id)
    ORDER BY m.created_at DESC, m.id DESC
    LIMIT v_page_size + 1
  ),
  page AS (
    SELECT
      m.id,
      m.user_id,
      m.user_public_id,
      p.first_name AS user_first_name,
      p.last_name  AS user_last_name,
      p.email      AS user_email,
      p.avatar_url AS user_avatar_url,
      p.updated_at AS user_updated_at,
      m.action,
      m.entity_type,
      m.entity_id,
      m.before_data,
      m.after_data,
      m.ip_address,
      m.created_at
    FROM with_one_more m
    LEFT JOIN public.profiles p ON p.id = m.user_id
    ORDER BY m.created_at DESC, m.id DESC
    LIMIT v_page_size
  )
  SELECT
    (SELECT COALESCE(json_agg(row_to_json(page) ORDER BY created_at DESC, id DESC), '[]'::json) FROM page),
    (SELECT count(*) FROM with_one_more) > v_page_size,
    (
      SELECT encode(convert_to(json_build_object('created_at', created_at, 'id', id)::text, 'UTF8'), 'base64')
      FROM page ORDER BY created_at, id LIMIT 1
    ),
    CASE WHEN p_cursor IS NULL THEN COALESCE(v_total_count, (SELECT count(*) FROM matching)) END
  INTO v_logs, v_has_more, v_next_cursor, v_total_count;

  RETURN json_build_object(
    'data',        v_logs,
    'has_more',    v_has_more,
    'next_cursor', CASE WHEN v_has_more THEN v_next_cursor END,
    'total_count', v_total_count
  );
END;
$$;
GRANT EXECUTE ON FUNCTION public.get_admin_audit_logs(text, integer, text, text, text, timestamptz, timestamptz) TO authenticated, service_role;

CREATE FUNCTION public.record_sign_in()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_actor_id uuid := identity_private.user_for_supabase_subject(NEW.user_id);
BEGIN
  IF v_actor_id IS NULL THEN RETURN NEW; END IF;
  INSERT INTO public.audit_logs (user_id, action, entity_type)
  VALUES (v_actor_id, 'login', 'auth');

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE LOG 'record_sign_in failed for user % (SQLSTATE %)', NEW.user_id, SQLSTATE;
  RETURN NEW;
END;
$$;
COMMENT ON FUNCTION public.record_sign_in() IS 'Writes the login audit row for every new auth session. Entering the current password again to change an email or a password also creates a session, so it leaves a login row too, as do a sign-up and an email link. Its own failure goes to the Postgres log and never blocks the sign-in.';

CREATE TRIGGER on_auth_session_created AFTER INSERT ON auth.sessions
  FOR EACH ROW EXECUTE FUNCTION public.record_sign_in();

CREATE FUNCTION public.record_signup()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_actor_id uuid := identity_private.user_for_supabase_subject(NEW.id);
BEGIN
  IF v_actor_id IS NULL THEN RETURN NEW; END IF;

  INSERT INTO public.audit_logs (user_id, action, entity_type)
  SELECT v_actor_id, 'signup', 'auth'
  WHERE NOT EXISTS (
    SELECT 1 FROM public.audit_logs WHERE user_id = v_actor_id AND action = 'signup'
  );

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE LOG 'record_signup failed for user % (SQLSTATE %)', NEW.id, SQLSTATE;
  RETURN NEW;
END;
$$;
COMMENT ON FUNCTION public.record_signup() IS 'Writes the signup audit row once per user, when the email becomes confirmed: at creation where no confirmation is asked, or later through the emailed code, an accepted invitation or an admin. Its own failure goes to the Postgres log and never blocks the sign-up.';

CREATE TRIGGER on_auth_user_created_confirmed AFTER INSERT ON auth.users
  FOR EACH ROW WHEN (NEW.email_confirmed_at IS NOT NULL) EXECUTE FUNCTION public.record_signup();
CREATE TRIGGER on_auth_user_first_confirmed AFTER UPDATE OF email_confirmed_at ON auth.users
  FOR EACH ROW WHEN (OLD.email_confirmed_at IS NULL AND NEW.email_confirmed_at IS NOT NULL) EXECUTE FUNCTION public.record_signup();

CREATE FUNCTION public.record_auth_change()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_actor_id uuid := identity_private.user_for_supabase_subject(NEW.id);
BEGIN
  IF v_actor_id IS NULL THEN RETURN NEW; END IF;
  INSERT INTO public.audit_logs (user_id, action, entity_type)
  VALUES (v_actor_id, TG_ARGV[0], 'auth');

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE LOG 'record_auth_change failed for user % (SQLSTATE %)', NEW.id, SQLSTATE;
  RETURN NEW;
END;
$$;
COMMENT ON FUNCTION public.record_auth_change() IS 'Writes the audit row of a changed password, a requested email change or a changed email, without its value. Its own failure goes to the Postgres log and never blocks the change. The triggers name a column that Supabase Auth writes only in the real operation: a password change clears recovery_token, while re-encrypting the same password at sign-in does not; a request for a new email fills email_change; a person confirming a new email clears email_change in the same statement, while an admin change does not and is recorded by the admin action with its actor. The row names the person whose password changed and no actor, so a password set by an admin looks like one the person set. Clearing a password when the email is proved writes no row, and neither does the first password in the hour after it; later it does, because an open session can add one without a current password. A NULL password with a confirmation or an invitation sent tells that case apart from an account that never had one. Accepting an invite stores a random password before it confirms the email, so a first password on an unconfirmed invite writes no row either. Asking again for the address that is already pending writes no second row.';

CREATE TRIGGER on_auth_user_password_changed AFTER UPDATE OF recovery_token ON auth.users
  FOR EACH ROW WHEN (
    OLD.encrypted_password IS DISTINCT FROM NEW.encrypted_password
    AND (
      OLD.encrypted_password <> ''
      OR (OLD.encrypted_password = '' AND (OLD.invited_at IS NULL OR OLD.email_confirmed_at IS NOT NULL))
      OR (OLD.encrypted_password IS NULL AND OLD.invited_at IS NULL AND OLD.confirmation_sent_at IS NULL)
      OR (OLD.encrypted_password IS NULL AND OLD.email_confirmed_at < now() - interval '1 hour')
    )
  ) EXECUTE FUNCTION public.record_auth_change('password_changed');
CREATE TRIGGER on_auth_user_email_change_requested AFTER UPDATE OF email_change ON auth.users
  FOR EACH ROW WHEN (COALESCE(NEW.email_change, '') <> '' AND OLD.email_change IS DISTINCT FROM NEW.email_change)
  EXECUTE FUNCTION public.record_auth_change('email_change_requested');
CREATE TRIGGER on_auth_user_email_confirmed AFTER UPDATE OF email_change ON auth.users
  FOR EACH ROW WHEN (OLD.email IS DISTINCT FROM NEW.email) EXECUTE FUNCTION public.record_auth_change('email_changed');

CREATE FUNCTION public.is_password_change_recorded(p_subject uuid)
RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  PERFORM public.assert_internal_role();

  RETURN EXISTS (
    SELECT 1
    FROM public.audit_logs
    WHERE user_id = identity_private.user_for_supabase_subject(p_subject)
      AND action = 'password_changed'
      AND created_at > now() - interval '5 minutes'
  );
END;
$$;
COMMENT ON FUNCTION public.is_password_change_recorded(uuid) IS 'Supabase Auth also announces the first password of a sign-up as a change. record_auth_change() writes no row for that one, so send-email-hook asks here before it sends the notice.';
GRANT EXECUTE ON FUNCTION public.is_password_change_recorded(uuid) TO service_role;
