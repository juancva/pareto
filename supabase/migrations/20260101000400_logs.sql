CREATE FUNCTION private.enforce_append_only()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'DELETE' AND current_setting('app.purge_context', true) = 'true'
     AND TG_TABLE_NAME IN ('system_logs', 'email_logs', 'email_events') THEN
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE' AND TG_TABLE_NAME <> 'audit_logs' AND private.only_unlinks_deleted_users(
       pg_catalog.to_jsonb(OLD), pg_catalog.to_jsonb(NEW),
       ARRAY['user_id', 'published_by']
     ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Table % is append-only; UPDATE and DELETE are not permitted', TG_TABLE_NAME
    USING ERRCODE = '42501';
END;
$$;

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
  FOR EACH ROW EXECUTE FUNCTION private.enforce_append_only();

ALTER TABLE public.system_logs ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON public.system_logs TO service_role;

CREATE FUNCTION public.log_event(p_level text, p_source text, p_message text, p_context jsonb DEFAULT '{}')
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  PERFORM private.assert_internal_role();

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

CREATE FUNCTION private.log_failure(p_source text, p_message text, p_context jsonb)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.system_logs (level, source, message, context)
  VALUES ('error', p_source, p_message, p_context);
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING '% could not log a failure: %', p_source, SQLSTATE;
END;
$$;

CREATE TABLE public.audit_logs (
  id                     uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id               uuid,
  actor_public_id        text,
  action                 text        NOT NULL,
  entity_type            text,
  entity_id              text,
  organization_public_id text,
  before_data            jsonb,
  after_data             jsonb,
  created_at             timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_audit_logs_created_at_id ON public.audit_logs (created_at DESC, id DESC);
CREATE INDEX idx_audit_logs_entity ON public.audit_logs (entity_type, entity_id);
CREATE INDEX idx_audit_logs_actor_id_created_at ON public.audit_logs (actor_id, created_at);
CREATE INDEX idx_audit_logs_actor_public_id_created_at ON public.audit_logs (actor_public_id, created_at);
CREATE INDEX idx_audit_logs_organization_public_id_created_at ON public.audit_logs (organization_public_id, created_at);
CREATE INDEX idx_audit_logs_action_trgm ON public.audit_logs USING gin (private.immutable_unaccent(action) extensions.gin_trgm_ops);
CREATE INDEX idx_audit_logs_entity_id_trgm ON public.audit_logs USING gin (private.immutable_unaccent(entity_id) extensions.gin_trgm_ops);
CREATE INDEX idx_audit_logs_entity_type_trgm ON public.audit_logs USING gin (private.immutable_unaccent(entity_type) extensions.gin_trgm_ops);

CREATE FUNCTION private.set_audit_public_ids()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_entity_id uuid := CASE WHEN pg_input_is_valid(NEW.entity_id, 'uuid') THEN NEW.entity_id::uuid END;
BEGIN
  NEW.actor_public_id := (SELECT public_id FROM public.profiles WHERE id = NEW.actor_id);
  NEW.entity_id := COALESCE(
    CASE NEW.entity_type
      WHEN 'user' THEN (SELECT public_id FROM public.profiles WHERE id = v_entity_id)
      WHEN 'organization' THEN (SELECT public_id FROM public.organizations WHERE id = v_entity_id)
    END,
    NEW.entity_id
  );
  IF NEW.entity_type = 'organization' THEN
    NEW.organization_public_id := NEW.entity_id;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER append_only_audit_logs BEFORE DELETE OR UPDATE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION private.enforce_append_only();
CREATE TRIGGER set_public_ids BEFORE INSERT ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION private.set_audit_public_ids();

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON public.audit_logs TO service_role;

CREATE FUNCTION public.log_audit_event(
  p_actor_id uuid,
  p_action text,
  p_entity_type text DEFAULT NULL,
  p_entity_id text DEFAULT NULL,
  p_before_data jsonb DEFAULT NULL,
  p_after_data jsonb DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  PERFORM private.assert_internal_role();

  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, before_data, after_data)
  VALUES (p_actor_id, p_action, p_entity_type, p_entity_id, p_before_data, p_after_data);
END;
$$;
GRANT EXECUTE ON FUNCTION public.log_audit_event(uuid, text, text, text, jsonb, jsonb) TO service_role;

CREATE FUNCTION private.answer_recorded_refusal(
  p_code text,
  p_message text,
  p_attempted_action text,
  p_user_id uuid,
  p_org_id uuid DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  c_recorded_per_minute constant integer := 10;
  c_reasons constant jsonb := '{"42501": "forbidden", "ACC03": "cannot_modify_self", "P0002": "target_not_found"}'::jsonb;
  v_actor_id             uuid := (SELECT public.get_my_actor_id());
  v_is_answered_by_http  boolean := current_setting('request.method', true) = 'POST';
  v_recorded_last_minute integer;
BEGIN
  IF v_actor_id IS NULL OR v_is_answered_by_http IS NOT TRUE THEN
    RAISE EXCEPTION USING ERRCODE = p_code, MESSAGE = p_message;
  END IF;

  SELECT count(*) INTO v_recorded_last_minute
  FROM public.audit_logs
  WHERE actor_id = v_actor_id AND action = 'access.refused' AND created_at > now() - interval '1 minute'
    AND after_data ->> 'attempted_action' = p_attempted_action;

  IF v_recorded_last_minute <= c_recorded_per_minute THEN
    INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, organization_public_id, after_data)
    VALUES (
      v_actor_id,
      'access.refused',
      'user',
      p_user_id::text,
      (SELECT public_id FROM public.organizations WHERE id = p_org_id),
      jsonb_build_object('attempted_action', p_attempted_action, 'reason', c_reasons ->> p_code)
        || CASE WHEN v_recorded_last_minute = c_recorded_per_minute THEN '{"further_refusals_suppressed": true}' ELSE '{}' END::jsonb
    );
  END IF;

  PERFORM set_config('response.status', '403', true);
  RETURN json_build_object('code', p_code, 'message', p_message, 'details', NULL, 'hint', NULL);
END;
$$;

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
  c_max_counted constant int := 10000;
  v_page_size   int := GREATEST(LEAST(p_page_size, 100), 1);
  v_pattern     text := private.search_pattern(p_search);
  v_people      uuid[];
  v_public_ids  text[];
  v_cursor_ts   timestamptz;
  v_cursor_id   uuid;
  v_logs        json;
  v_has_more    boolean;
  v_next_cursor text;
  v_total_count int;
BEGIN
  PERFORM private.require_admin();

  IF p_cursor IS NOT NULL THEN
    BEGIN
      SELECT created_at, id INTO v_cursor_ts, v_cursor_id
      FROM json_to_record(convert_from(decode(p_cursor, 'base64'), 'UTF8')::json)
        AS last_seen(created_at timestamptz, id uuid);
      IF v_cursor_ts IS NULL OR v_cursor_id IS NULL THEN
        RAISE EXCEPTION 'Incomplete cursor';
      END IF;
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION 'Invalid cursor' USING ERRCODE = '22023';
    END;
  END IF;

  IF v_pattern IS NOT NULL THEN
    SELECT array_agg(p.id), array_agg(p.public_id) INTO v_people, v_public_ids
    FROM public.profiles p
    WHERE private.person_search_text(p.first_name, p.last_name, p.email) ILIKE v_pattern;
  ELSIF num_nonnulls(p_cursor, p_action, p_entity_type, p_date_from, p_date_to) = 0 THEN
    SELECT NULLIF(reltuples, -1)::int INTO v_total_count
    FROM pg_catalog.pg_class WHERE oid = 'public.audit_logs'::regclass;
  END IF;

  WITH matching AS NOT MATERIALIZED (
    SELECT al.*
    FROM public.audit_logs al
    WHERE (
        v_pattern IS NULL
        OR private.immutable_unaccent(al.action) ILIKE replace(v_pattern, ' ', '\_')
        OR private.immutable_unaccent(al.entity_type) ILIKE v_pattern
        OR private.immutable_unaccent(al.entity_id) ILIKE v_pattern
        OR al.actor_public_id = TRIM(p_search)
        OR al.organization_public_id = TRIM(p_search)
        OR al.actor_id = ANY (v_people)
        OR (al.entity_type = 'user' AND al.entity_id = ANY (v_public_ids))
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
      m.actor_public_id,
      p.first_name AS actor_first_name,
      p.last_name  AS actor_last_name,
      p.email      AS actor_email,
      m.action,
      m.entity_type,
      m.entity_id,
      m.organization_public_id,
      m.before_data,
      m.after_data,
      m.created_at
    FROM with_one_more m
    LEFT JOIN public.profiles p ON p.id = m.actor_id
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
    CASE WHEN p_cursor IS NULL THEN COALESCE(v_total_count, (
      SELECT CASE WHEN count(*) <= c_max_counted THEN count(*) END
      FROM (SELECT 1 FROM matching LIMIT c_max_counted + 1) counted
    )) END
  INTO v_logs, v_has_more, v_next_cursor, v_total_count;

  RETURN json_build_object(
    'data',        v_logs,
    'has_more',    v_has_more,
    'next_cursor', CASE WHEN v_has_more THEN v_next_cursor END,
    'total_count', v_total_count
  );
END;
$$;
GRANT EXECUTE ON FUNCTION public.get_admin_audit_logs(text, integer, text, text, text, timestamptz, timestamptz) TO authenticated;

CREATE FUNCTION private.record_auth_event()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_action     text := TG_ARGV[0];
  v_subject_id uuid := to_jsonb(NEW) ->> TG_ARGV[1];
BEGIN
  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id)
  SELECT account.user_id, v_action, 'user', account.user_id::text
  FROM private.user_for_supabase_subject(v_subject_id) AS account(user_id)
  WHERE account.user_id IS NOT NULL
    AND (v_action <> 'user.signed_up' OR NOT EXISTS (
      SELECT 1 FROM public.audit_logs earlier
      WHERE earlier.actor_id = account.user_id AND earlier.action = 'user.signed_up'
    ));
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  PERFORM private.log_failure(
    'trigger.record_auth_event', 'An event of an account is not in the Audit Log',
    jsonb_build_object('action', v_action, 'auth_user_id', v_subject_id, 'error', SQLSTATE || ' ' || SQLERRM)
  );
  RETURN NULL;
END;
$$;

CREATE TRIGGER on_auth_session_created AFTER INSERT ON auth.sessions
  FOR EACH ROW EXECUTE FUNCTION private.record_auth_event('user.logged_in', 'user_id');
CREATE TRIGGER on_auth_user_created_confirmed AFTER INSERT ON auth.users
  FOR EACH ROW WHEN (NEW.email_confirmed_at IS NOT NULL) EXECUTE FUNCTION private.record_auth_event('user.signed_up', 'id');
CREATE TRIGGER on_auth_user_first_confirmed AFTER UPDATE OF email_confirmed_at ON auth.users
  FOR EACH ROW WHEN (OLD.email_confirmed_at IS NULL AND NEW.email_confirmed_at IS NOT NULL) EXECUTE FUNCTION private.record_auth_event('user.signed_up', 'id');
CREATE TRIGGER on_auth_user_password_changed AFTER UPDATE OF recovery_token ON auth.users
  FOR EACH ROW WHEN (
    OLD.encrypted_password IS DISTINCT FROM NEW.encrypted_password
    AND (
      OLD.encrypted_password <> ''
      OR (OLD.encrypted_password = '' AND (OLD.invited_at IS NULL OR OLD.email_confirmed_at IS NOT NULL))
      OR (OLD.encrypted_password IS NULL AND OLD.invited_at IS NULL AND OLD.confirmation_sent_at IS NULL)
      OR (OLD.encrypted_password IS NULL AND OLD.email_confirmed_at < now() - interval '1 hour')
    )
  ) EXECUTE FUNCTION private.record_auth_event('user.password_changed', 'id');
CREATE TRIGGER on_auth_user_email_change_requested AFTER UPDATE OF email_change ON auth.users
  FOR EACH ROW WHEN (COALESCE(NEW.email_change, '') <> '' AND OLD.email_change IS DISTINCT FROM NEW.email_change)
  EXECUTE FUNCTION private.record_auth_event('user.email_change_requested', 'id');
CREATE TRIGGER on_auth_user_email_confirmed AFTER UPDATE OF email_change ON auth.users
  FOR EACH ROW WHEN (OLD.email IS DISTINCT FROM NEW.email) EXECUTE FUNCTION private.record_auth_event('user.email_changed', 'id');

CREATE FUNCTION public.is_awaiting_first_password(p_subject uuid)
RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  PERFORM private.assert_internal_role();

  RETURN EXISTS (
    SELECT 1
    FROM auth.users
    WHERE id = p_subject
      AND encrypted_password IS NULL
      AND email_confirmed_at > now() - interval '1 hour'
  );
END;
$$;
COMMENT ON FUNCTION public.is_awaiting_first_password(uuid) IS 'Supabase Auth calls send-email-hook before it commits a first password, so encrypted_password is still NULL here.';
GRANT EXECUTE ON FUNCTION public.is_awaiting_first_password(uuid) TO service_role;
