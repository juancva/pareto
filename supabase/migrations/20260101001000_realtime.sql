CREATE POLICY "Public topic everyone" ON realtime.messages FOR SELECT TO anon, authenticated
  USING (realtime.topic() = 'public');
CREATE POLICY "Profile topic owner only" ON realtime.messages FOR SELECT TO authenticated
  USING (realtime.topic() = 'user:' || (SELECT public.get_my_actor_id())::text || ':profile');

CREATE FUNCTION private.announce_change()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  c_event   constant text := 'table_changed';
  v_id      text := gen_random_uuid();
  v_topics  text[];
  v_unsent  int;
  v_cause   text;
  v_problem text;
  v_nobody_connected_for_days constant boolean :=
    to_regclass('realtime.messages_' || to_char(timezone('utc', now()), 'YYYY_MM_DD')) IS NULL;
BEGIN
  BEGIN
    EXECUTE format(
      'SELECT array_agg(DISTINCT CASE WHEN hears.is_public THEN ''public'' ELSE ''user:'' || hears.person_id || '':profile'' END)
       FROM (SELECT array_agg(ROW(rows.*)::public.%1$I) AS list FROM (%2$s) rows) changed
       CROSS JOIN LATERAL private.%3$I(changed.list) hears
       WHERE changed.list IS NOT NULL AND (hears.is_public OR hears.person_id IS NOT NULL)',
      TG_TABLE_NAME,
      CASE TG_OP
        WHEN 'INSERT' THEN 'SELECT * FROM after_change'
        WHEN 'DELETE' THEN 'SELECT * FROM before_change'
        ELSE 'SELECT * FROM before_change UNION ALL SELECT * FROM after_change'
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
    IF v_unsent > 0 AND NOT v_nobody_connected_for_days THEN
      v_cause := 'notices dropped';
      v_problem := format('realtime.send dropped %s of %s notices', v_unsent, cardinality(v_topics));
    END IF;
  EXCEPTION WHEN OTHERS THEN
    v_cause := SQLSTATE;
    v_problem := SQLERRM;
  END;

  IF v_cause IS NOT NULL THEN
    PERFORM private.report_failure(
      'trigger.announce_change', 'A change was saved without telling everyone who sees it', v_cause,
      jsonb_build_object('table', TG_TABLE_NAME, 'operation', TG_OP, 'error', v_problem)
    );
  END IF;

  RETURN NULL;
END;
$$;
COMMENT ON FUNCTION private.announce_change() IS 'Keep extension and private in the count: without them it cannot use the partial index of realtime.messages.';

CREATE FUNCTION private.announce_changes_of(p_table regclass)
RETURNS void
LANGUAGE plpgsql SET search_path = ''
AS $$
BEGIN
  EXECUTE format(
    'CREATE TRIGGER announce_insert AFTER INSERT ON %1$s
       REFERENCING NEW TABLE AS after_change FOR EACH STATEMENT EXECUTE FUNCTION private.announce_change();
     CREATE TRIGGER announce_update AFTER UPDATE ON %1$s
       REFERENCING OLD TABLE AS before_change NEW TABLE AS after_change FOR EACH STATEMENT EXECUTE FUNCTION private.announce_change();
     CREATE TRIGGER announce_delete AFTER DELETE ON %1$s
       REFERENCING OLD TABLE AS before_change FOR EACH STATEMENT EXECUTE FUNCTION private.announce_change();',
    p_table
  );
END;
$$;

CREATE FUNCTION private.active_people(p_ids uuid[])
RETURNS SETOF uuid
LANGUAGE sql STABLE SET search_path = ''
AS $$
  SELECT id FROM public.profiles WHERE id = ANY (p_ids) AND is_active AND deleted_at IS NULL
$$;

CREATE FUNCTION private.who_hears_about_profiles(p_changed public.profiles[])
RETURNS TABLE(person_id uuid, is_public boolean)
LANGUAGE sql STABLE SET search_path = ''
AS $$
  WITH changed AS (
    SELECT id, count(*) = 1 OR count(DISTINCT to_jsonb(version) - '{theme_preference,updated_at,updated_by}'::text[]) > 1 AS others_see_it
    FROM unnest(p_changed) version
    GROUP BY id
  ),
  seen AS (
    SELECT id FROM changed WHERE others_see_it
  ),
  shared_workspaces AS (
    SELECT DISTINCT w.id
    FROM seen
    JOIN public.workspace_members mine ON mine.user_id = seen.id AND mine.deleted_at IS NULL
    JOIN public.workspaces w ON w.id = mine.workspace_id AND w.deleted_at IS NULL
  )
  SELECT id, false FROM changed
  UNION
  SELECT person_id, false
  FROM private.active_people(ARRAY(
    SELECT id FROM private.active_admin_ids() id
    UNION
    SELECT colleague.user_id
    FROM shared_workspaces w
    JOIN public.workspace_members colleague ON colleague.workspace_id = w.id AND colleague.deleted_at IS NULL
    UNION
    SELECT invited.id
    FROM seen
    JOIN public.workspace_invitations i ON i.invited_by = seen.id
    JOIN public.profiles invited ON invited.email = i.email
    WHERE private.is_open(i)
    UNION
    SELECT invited.id
    FROM seen
    JOIN public.workspace_members owner
      ON owner.user_id = seen.id AND owner.workspace_role = 'owner' AND owner.deleted_at IS NULL
    JOIN public.workspace_invitations i ON i.workspace_id = owner.workspace_id
    JOIN public.profiles invited ON invited.email = i.email
    WHERE private.is_open(i)
    UNION
    SELECT invited.id
    FROM seen
    JOIN public.app_invitations i ON i.invited_by = seen.id
    JOIN public.profiles invited ON invited.email = i.email
    WHERE private.is_app_invitation_open(i)
  )) person_id;
$$;

SELECT private.announce_changes_of('public.profiles');

CREATE FUNCTION private.who_hears_about_workspaces(p_changed public.workspaces[])
RETURNS TABLE(person_id uuid, is_public boolean)
LANGUAGE sql STABLE SET search_path = ''
AS $$
  SELECT person_id, false
  FROM private.active_people(ARRAY(
    SELECT m.user_id AS id
    FROM unnest(p_changed) changed
    JOIN public.workspace_members m ON m.workspace_id = changed.id AND m.deleted_at IS NULL
    UNION
    SELECT invited.id
    FROM unnest(p_changed) changed
    JOIN public.workspace_invitations i ON i.workspace_id = changed.id
    JOIN public.profiles invited ON invited.email = i.email
    WHERE private.is_open(i)
  )) person_id;
$$;

SELECT private.announce_changes_of('public.workspaces');

CREATE FUNCTION private.who_hears_about_workspace_members(p_changed public.workspace_members[])
RETURNS TABLE(person_id uuid, is_public boolean)
LANGUAGE sql STABLE SET search_path = ''
AS $$
  WITH changed AS (
    SELECT workspace_id, user_id, workspace_role FROM unnest(p_changed) WHERE deleted_at IS NULL
  )
  SELECT person_id, false
  FROM private.active_people(ARRAY(
    SELECT user_id AS id FROM changed
    UNION
    SELECT user_id
    FROM public.workspace_members
    WHERE workspace_id = ANY (ARRAY(SELECT workspace_id FROM changed)) AND deleted_at IS NULL
    UNION
    SELECT invited.id
    FROM changed
    JOIN public.workspace_invitations i
      ON i.workspace_id = changed.workspace_id
     AND (changed.workspace_role = 'owner' OR i.invited_by = changed.user_id)
    JOIN public.profiles invited ON invited.email = i.email
    WHERE private.is_open(i)
  )) person_id;
$$;

SELECT private.announce_changes_of('public.workspace_members');

CREATE FUNCTION private.who_hears_about_workspace_invitations(p_changed public.workspace_invitations[])
RETURNS TABLE(person_id uuid, is_public boolean)
LANGUAGE sql STABLE SET search_path = ''
AS $$
  WITH changed AS (
    SELECT workspace_id, email FROM unnest(p_changed) WHERE accepted_at IS NULL AND revoked_at IS NULL
  )
  SELECT person_id, false
  FROM private.active_people(ARRAY(
    SELECT user_id
    FROM public.workspace_members
    WHERE workspace_id = ANY (ARRAY(SELECT workspace_id FROM changed))
      AND private.workspace_roles_managed_by(workspace_role) <> '{}' AND deleted_at IS NULL
    UNION
    SELECT invited.id FROM changed JOIN public.profiles invited ON invited.email = changed.email
  )) person_id;
$$;

SELECT private.announce_changes_of('public.workspace_invitations');

CREATE FUNCTION private.who_hears_about_app_settings(p_changed public.app_settings[])
RETURNS TABLE(person_id uuid, is_public boolean)
LANGUAGE sql STABLE SET search_path = ''
AS $$
  SELECT id, false FROM private.active_admin_ids() id
  UNION
  SELECT NULL, true FROM unnest(p_changed) changed WHERE changed.is_public AND changed.deleted_at IS NULL;
$$;

SELECT private.announce_changes_of('public.app_settings');

CREATE FUNCTION private.who_hears_about_legal_pages(p_changed public.legal_pages[])
RETURNS TABLE(person_id uuid, is_public boolean)
LANGUAGE sql STABLE SET search_path = ''
AS $$
  SELECT id, false FROM private.active_admin_ids() id
  UNION
  SELECT NULL, true FROM unnest(p_changed) changed WHERE changed.is_published AND changed.deleted_at IS NULL;
$$;

SELECT private.announce_changes_of('public.legal_pages');

CREATE FUNCTION private.who_hears_about_audit_logs(p_changed public.audit_logs[])
RETURNS TABLE(person_id uuid, is_public boolean)
LANGUAGE sql STABLE SET search_path = ''
AS $$
  SELECT id, false FROM private.active_admin_ids() id;
$$;

SELECT private.announce_changes_of('public.audit_logs');

CREATE FUNCTION private.who_hears_about_email_template_versions(p_changed public.email_template_versions[])
RETURNS TABLE(person_id uuid, is_public boolean)
LANGUAGE sql STABLE SET search_path = ''
AS $$
  SELECT id, false FROM private.active_admin_ids() id;
$$;

SELECT private.announce_changes_of('public.email_template_versions');

CREATE FUNCTION private.who_hears_about_app_invitations(p_changed public.app_invitations[])
RETURNS TABLE(person_id uuid, is_public boolean)
LANGUAGE sql STABLE SET search_path = ''
AS $$
  WITH changed AS (
    SELECT email FROM unnest(p_changed) WHERE accepted_at IS NULL AND revoked_at IS NULL
  )
  SELECT admin_id, false FROM private.active_admin_ids() admin_id WHERE EXISTS (SELECT 1 FROM changed)
  UNION
  SELECT invited.id, false
  FROM changed
  JOIN public.profiles invited ON invited.email = changed.email AND invited.is_active AND invited.deleted_at IS NULL;
$$;

SELECT private.announce_changes_of('public.app_invitations');
