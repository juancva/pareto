SELECT gin_clean_pending_list(index.oid)
FROM pg_class index JOIN pg_am method ON method.oid = index.relam
WHERE method.amname = 'gin' AND index.relkind = 'i' AND index.relnamespace = 'public'::regnamespace;

SET LOCAL session_replication_role = replica;
UPDATE public.profiles SET app_role = 'standard' WHERE app_role = 'admin';
SET LOCAL session_replication_role = DEFAULT;

CREATE SCHEMA probe;
GRANT USAGE ON SCHEMA probe TO authenticated, service_role;

CREATE FUNCTION probe.id(p_name text) RETURNS uuid LANGUAGE sql IMMUTABLE
AS $$ SELECT md5('viewer test: ' || p_name)::uuid $$;
GRANT EXECUTE ON FUNCTION probe.id(text) TO authenticated, service_role;

CREATE FUNCTION probe.public_id(p_workspace text) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER
AS $$ SELECT public_id FROM public.workspaces WHERE id = probe.id(p_workspace) $$;
GRANT EXECUTE ON FUNCTION probe.public_id(text) TO authenticated;

CREATE TABLE probe.person (name text PRIMARY KEY, id uuid, email text);
INSERT INTO probe.person
SELECT name, probe.id(name), 'viewer-' || lower(name) || '@example.test'
FROM unnest(ARRAY[
  'admin', 'otherAdmin', 'formerAdmin', 'owner', 'member', 'southOwner', 'workspaceAdmin', 'southMember',
  'invited', 'otherInvited', 'outsider', 'deactivated', 'former', 'newcomer'
]) name;

UPDATE private.issuers SET issuer = 'viewer-test' WHERE key = 'supabase';

CREATE FUNCTION probe.sign_up(p_name text) RETURNS void LANGUAGE sql
AS $$
  INSERT INTO auth.users (id, email, aud, role, email_confirmed_at, raw_user_meta_data)
  SELECT id, email, 'authenticated', 'authenticated', now(), jsonb_build_object('first_name', name)
  FROM probe.person WHERE name = p_name;
$$;

CREATE FUNCTION probe.open_session(p_name text) RETURNS void LANGUAGE sql
AS $$
  INSERT INTO auth.sessions (id, user_id, created_at, updated_at)
  VALUES (probe.id(p_name), probe.id(p_name), now(), now());
$$;

DO $$ BEGIN
  PERFORM probe.sign_up(name), probe.open_session(name)
  FROM probe.person WHERE name <> 'newcomer';
END $$;

SET LOCAL app.bypass_columns = 'app_role,is_active,deactivated_at';
UPDATE public.profiles SET app_role = 'admin' WHERE id IN (probe.id('admin'), probe.id('otherAdmin'), probe.id('formerAdmin'));
UPDATE public.profiles SET app_role = 'standard' WHERE id = probe.id('formerAdmin');

INSERT INTO public.workspaces (id, name) VALUES (probe.id('north'), 'North'), (probe.id('south'), 'South');
INSERT INTO public.workspace_members (workspace_id, user_id, workspace_role, deleted_at)
SELECT probe.id(workspace), probe.id(person), workspace_role, deleted_at
FROM (VALUES
  ('north', 'owner', 'owner', NULL),
  ('north', 'member', 'member', NULL),
  ('south', 'southOwner', 'owner', NULL),
  ('south', 'workspaceAdmin', 'admin', NULL),
  ('south', 'member', 'member', NULL),
  ('south', 'southMember', 'member', NULL),
  ('south', 'deactivated', 'member', NULL),
  ('south', 'former', 'member', now())
) membership (workspace, person, workspace_role, deleted_at);
UPDATE public.profiles SET is_active = false, deactivated_at = now() WHERE id = probe.id('deactivated');
SET LOCAL app.bypass_columns = '';

INSERT INTO public.workspace_invitations (id, workspace_id, email, workspace_role, invited_by, code_hash, expires_at, created_at)
SELECT probe.id('invitation of ' || person.name), probe.id('south'), person.email, 'member', probe.id(inviter),
       sha256(convert_to('code of ' || person.name, 'UTF8')), now() + interval '7 days', now() - interval '1 day'
FROM (VALUES ('invited', 'workspaceAdmin'), ('otherInvited', 'southOwner')) invitation (name, inviter)
JOIN probe.person USING (name);

INSERT INTO public.audit_logs (actor_id, action)
VALUES (probe.id('member'), 'viewer.test'), (probe.id('outsider'), 'viewer.test');
DELETE FROM public.legal_pages;
INSERT INTO public.legal_pages (slug, title, content_html, is_published, updated_by)
VALUES ('terms', 'Terms', '<p>Terms</p>', true, probe.id('member')), ('privacy', 'Privacy', '<p>Privacy</p>', false, NULL);
INSERT INTO public.app_settings (key, value, value_type, is_public)
VALUES ('viewer_public', '"a"', 'string', true), ('viewer_private', '"a"', 'string', false), ('email_viewer', 'true', 'boolean', false);

CREATE FUNCTION probe.plan_once(p_function regprocedure) RETURNS void LANGUAGE plpgsql
AS $$
DECLARE
  v_body       text := (SELECT prosrc FROM pg_proc WHERE oid = p_function);
  v_is_set     boolean := (SELECT proretset FROM pg_proc WHERE oid = p_function);
  v_definition text := pg_get_functiondef(p_function);
BEGIN
  IF v_definition NOT LIKE '%LANGUAGE sql%' THEN
    RAISE EXCEPTION '% is not an SQL function', p_function;
  END IF;
  EXECUTE replace(
    replace(v_definition, 'LANGUAGE sql', 'LANGUAGE plpgsql'),
    v_body, format(
      CASE WHEN v_is_set THEN ' #variable_conflict use_column BEGIN RETURN QUERY %s; END ' ELSE ' BEGIN RETURN (%s); END ' END,
      rtrim(v_body, E'; \n')
    )
  );
END $$;
SELECT probe.plan_once(slow) FROM unnest(ARRAY[
  'private.usable_supabase_subject(uuid)',
  'private.supabase_subject(uuid)', 'private.has_other_active_owner(uuid, uuid)',
  'private.can_be_used(public.workspace_invitations)', 'private.can_app_invitation_be_used(public.app_invitations)', 'public.is_admin()',
  'public.get_my_actor_id()', 'private.is_workspace_admin(uuid)', 'private.confirmed_email(uuid)', 'public.my_memberships()',
  'public.get_my_workspaces()'
]::regprocedure[]) slow;

INSERT INTO realtime.messages (id, topic, extension, event, private)
VALUES (probe.id('message'), 'viewer-test', 'broadcast', 'viewer_test', true);

CREATE FUNCTION probe.rewrite(p_function text, p_from text, p_to text) RETURNS void LANGUAGE plpgsql
AS $$
DECLARE v_definition text := (
  SELECT pg_get_functiondef(oid) FROM pg_proc WHERE proname = p_function AND pronamespace IN ('public'::regnamespace, 'private'::regnamespace)
);
BEGIN
  IF position(p_from IN v_definition) = 0 THEN
    RAISE EXCEPTION '% has no "%" to rewrite', p_function, p_from;
  END IF;
  EXECUTE replace(v_definition, p_from, p_to);
END $$;

CREATE FUNCTION probe.roles_without_person() RETURNS text[] LANGUAGE sql
AS $$
  WITH missing AS (
    SELECT role FROM unnest(private.app_roles()) role
    WHERE role NOT IN (SELECT p.app_role FROM probe.person JOIN public.profiles p USING (id))
    UNION
    SELECT role FROM unnest(private.workspace_roles_managed_by('owner')) role
    WHERE role NOT IN (
      SELECT m.workspace_role FROM probe.person JOIN public.workspace_members m ON m.user_id = person.id AND m.deleted_at IS NULL
    )
  )
  SELECT coalesce(array_agg(role ORDER BY role), '{}') FROM missing;
$$;

CREATE TABLE probe.change (table_name text, operation text);
CREATE FUNCTION probe.record_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
AS $$ BEGIN
  IF EXISTS (SELECT FROM changed_rows) THEN
    INSERT INTO probe.change VALUES (TG_TABLE_NAME, TG_OP);
  END IF;
  RETURN NULL;
END $$;

CREATE FUNCTION probe.record_changes_of(p_tables jsonb) RETURNS void LANGUAGE plpgsql
AS $$
DECLARE v_table text; v_operation text;
BEGIN
  FOR v_table, v_operation IN
    SELECT t, o FROM jsonb_array_elements_text(p_tables) t, unnest(ARRAY['INSERT', 'UPDATE', 'DELETE']) o
  LOOP
    EXECUTE format(
      'CREATE TRIGGER viewer_test_%s AFTER %1$s ON public.%I REFERENCING %s TABLE AS changed_rows FOR EACH STATEMENT EXECUTE FUNCTION probe.record_change()',
      v_operation, v_table, CASE v_operation WHEN 'DELETE' THEN 'OLD' ELSE 'NEW' END
    );
  END LOOP;
END $$;

CREATE FUNCTION probe.become(p_name text) RETURNS void LANGUAGE plpgsql
AS $$ BEGIN
  PERFORM set_config('request.jwt.claims', CASE WHEN person.id IS NULL THEN '{}' ELSE jsonb_build_object(
           'sub', person.id, 'session_id', person.id, 'iss', 'viewer-test', 'aud', 'authenticated',
           'role', 'authenticated', 'exp', extract(epoch FROM now() + interval '1 hour')
         )::text END, true),
         set_config('role', CASE WHEN person.id IS NOT NULL THEN 'authenticated' WHEN p_name = 'visitor' THEN 'anon'
           WHEN p_name = 'service' THEN 'service_role' ELSE 'none' END, true)
  FROM (VALUES (p_name)) asked (name) LEFT JOIN probe.person USING (name);
END $$;

CREATE FUNCTION probe.can_join(p_name text, p_topic text) RETURNS boolean LANGUAGE plpgsql
AS $$
DECLARE
  v_message uuid := probe.id('message');
  v_joins   boolean;
BEGIN
  PERFORM probe.become(p_name), set_config('realtime.topic', p_topic, true);
  SELECT EXISTS (SELECT FROM realtime.messages WHERE id = v_message) INTO v_joins;
  PERFORM set_config('role', 'none', true), set_config('request.jwt.claims', '{}', true);
  RETURN v_joins;
END $$;

CREATE FUNCTION probe.can_publish(p_name text, p_topic text) RETURNS boolean LANGUAGE plpgsql
AS $$
BEGIN
  PERFORM probe.become(p_name), set_config('realtime.topic', p_topic, true);
  INSERT INTO realtime.messages (topic, extension, event, private) VALUES (p_topic, 'broadcast', 'forged', true);
  PERFORM set_config('role', 'none', true), set_config('request.jwt.claims', '{}', true);
  RETURN true;
EXCEPTION WHEN insufficient_privilege THEN
  RETURN false;
END $$;

CREATE TABLE probe.answer (turn int, person text, read text, call text, result text, refused boolean);
CREATE FUNCTION probe.ask_about(p_calls jsonb) RETURNS void LANGUAGE plpgsql
AS $$
DECLARE v_questions text := (
  SELECT string_agg(format(
    'BEGIN
       v_refused := false;
       SELECT jsonb_agg(to_jsonb(answer))::text INTO v_result FROM public.%1$s answer;
     EXCEPTION WHEN OTHERS THEN
       v_refused := SQLSTATE IN (''42501'', ''28000'', ''P0002'', ''INV01'', ''INV02'');
       v_result := CASE WHEN v_refused THEN ''refused'' ELSE ''broken: '' || SQLSTATE || '' '' || SQLERRM END;
     END;
     v_answers := v_answers || (p_turn, v_person, %2$L, %1$L, v_result, v_refused)::probe.answer;', call.sql, call.read
  ), E'\n')
  FROM jsonb_to_recordset(p_calls) call (read text, sql text)
);
BEGIN
  EXECUTE format(
    'CREATE FUNCTION probe.ask_everyone(p_turn int) RETURNS void LANGUAGE plpgsql AS $ask$
     DECLARE v_person text; v_result text; v_refused boolean; v_answers probe.answer[];
     BEGIN
       FOREACH v_person IN ARRAY (SELECT array_agg(name) || ''visitor''::text FROM probe.person) LOOP
         PERFORM probe.become(v_person);
         %s
         PERFORM set_config(''role'', ''none'', true), set_config(''request.jwt.claims'', ''{}'', true);
       END LOOP;
       INSERT INTO probe.answer SELECT * FROM unnest(v_answers);
     END $ask$', v_questions
  );
END $$;

CREATE FUNCTION probe.who_can_join() RETURNS text[] LANGUAGE sql
AS $$ SELECT coalesce(array_agg(name) FILTER (WHERE probe.can_join(name, 'user:' || id || ':profile')), '{}') FROM probe.person $$;

CREATE TABLE probe.notice (topic text, table_name text, inserted_at timestamp);
CREATE FUNCTION probe.record_notice() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
AS $$ BEGIN
  INSERT INTO probe.notice VALUES (NEW.topic, NEW.payload->>'table', NEW.inserted_at);
  RETURN NULL;
END $$;
CREATE TRIGGER record_notice AFTER INSERT ON realtime.messages FOR EACH ROW
WHEN (NEW.event = 'table_changed') EXECUTE FUNCTION probe.record_notice();

CREATE FUNCTION probe.notices_since(p_start timestamptz) RETURNS jsonb LANGUAGE sql
AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object('who', who, 'table', table_name, 'count', sent)), '[]')
  FROM (
    SELECT CASE WHEN n.topic = 'public' THEN 'public' ELSE coalesce(person.name, n.topic) END AS who,
           n.table_name, count(*) AS sent
    FROM probe.notice n
    LEFT JOIN probe.person ON n.topic = 'user:' || person.id || ':profile'
    WHERE n.inserted_at >= timezone('utc', p_start)
    GROUP BY 1, 2
  ) notice;
$$;

CREATE FUNCTION probe.run_step(p_turn int, p_step jsonb) RETURNS jsonb LANGUAGE plpgsql
AS $$
DECLARE
  v_joined text[] := probe.who_can_join();
  v_start  timestamptz := clock_timestamp();
  v_error  text;
BEGIN
  DELETE FROM probe.change;
  BEGIN
    PERFORM probe.become(coalesce(p_step->>'as', 'database'));
    EXECUTE p_step->>'do';
  EXCEPTION WHEN OTHERS THEN
    v_error := SQLSTATE || ' ' || SQLERRM;
  END;
  PERFORM set_config('role', 'none', true), set_config('request.jwt.claims', '{}', true);
  PERFORM probe.ask_everyone(p_turn);
  RETURN jsonb_build_object(
    'error', v_error,
    'changes', (
      SELECT coalesce(jsonb_agg(jsonb_build_object('table', table_name, 'operation', operation, 'statements', statements) ORDER BY table_name DESC), '[]')
      FROM (SELECT table_name, operation, count(*) AS statements FROM probe.change GROUP BY 1, 2) change
    ),
    'notices', probe.notices_since(v_start),
    'canJoin', to_jsonb(v_joined || probe.who_can_join()),
    'altered', (
      SELECT coalesce(jsonb_agg(jsonb_build_object('who', person, 'read', read)), '[]')
      FROM (
        SELECT DISTINCT person, read
        FROM probe.answer later JOIN probe.answer earlier USING (person, read, call)
        WHERE later.turn = p_turn AND earlier.turn = p_turn - 1
          AND NOT (later.refused AND earlier.refused) AND later.result IS DISTINCT FROM earlier.result
      ) altered
    ),
    'broken', (
      SELECT coalesce(jsonb_agg(DISTINCT person || ' ' || call || ' ' || result), '[]')
      FROM probe.answer WHERE turn >= p_turn - 1 AND result LIKE 'broken: %'
    )
  );
END $$;

CREATE FUNCTION probe.run_case(p_case jsonb) RETURNS jsonb LANGUAGE plpgsql
AS $$
DECLARE
  v_step    jsonb;
  v_turn    int := 0;
  v_results jsonb := '[]';
BEGIN
  IF p_case ? 'plant' THEN
    EXECUTE p_case->>'plant';
  END IF;
  FOR v_step IN SELECT * FROM jsonb_array_elements(p_case->'steps') LOOP
    IF v_step ? 'before' THEN
      EXECUTE v_step->>'before';
      v_turn := v_turn + 1;
      PERFORM probe.ask_everyone(v_turn);
    END IF;
    v_turn := v_turn + 1;
    v_results := v_results || probe.run_step(v_turn, v_step);
  END LOOP;
  RAISE EXCEPTION 'undo' USING ERRCODE = 'ZZ001';
EXCEPTION WHEN SQLSTATE 'ZZ001' THEN
  RETURN v_results;
END $$;

CREATE FUNCTION probe.save_with(p_plant text) RETURNS jsonb LANGUAGE plpgsql
AS $$
DECLARE
  v_start timestamptz := clock_timestamp();
  v_saved jsonb;
BEGIN
  CREATE TEMP TABLE alerted (body jsonb) ON COMMIT DROP;
  CREATE OR REPLACE FUNCTION private.call_edge_function(p_name text, p_body jsonb DEFAULT '{}') RETURNS void
    LANGUAGE sql SECURITY DEFINER AS 'INSERT INTO pg_temp.alerted VALUES (p_body)';
  EXECUTE p_plant;
  PERFORM probe.become('member');
  PERFORM public.update_my_profile(now(), p_first_name => 'Zed');
  PERFORM set_config('role', 'none', true), set_config('request.jwt.claims', '{}', true);
  v_saved := jsonb_build_object(
    'name', (SELECT first_name FROM public.profiles WHERE id = probe.id('member')),
    'notices', jsonb_array_length(probe.notices_since(v_start)),
    'alerted', (SELECT coalesce(jsonb_agg(body->'failure'), '[]') FROM pg_temp.alerted)
  );
  RAISE EXCEPTION 'undo' USING ERRCODE = 'ZZ001';
EXCEPTION WHEN SQLSTATE 'ZZ001' THEN
  RETURN v_saved;
END $$;

CREATE FUNCTION probe.who_can(p_action text) RETURNS jsonb LANGUAGE sql
AS $$
  SELECT coalesce(jsonb_agg(person.name || ' on ' || topic.name ORDER BY person.name, topic.name), '[]')
  FROM (SELECT name FROM probe.person UNION ALL SELECT 'visitor') person,
       (SELECT 'the topic of ' || name AS name, 'user:' || id || ':profile' AS topic
        FROM probe.person WHERE name IN ('outsider', 'southOwner')
        UNION ALL SELECT 'public', 'public' UNION ALL SELECT 'admin:users', 'admin:users') topic
  WHERE CASE p_action
    WHEN 'join' THEN probe.can_join(person.name, topic.topic)
    ELSE probe.can_publish(person.name, topic.topic)
  END;
$$;
