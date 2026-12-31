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
  v_problem text;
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
    IF v_unsent > 0 THEN
      v_problem := format('realtime.send dropped %s of %s notices', v_unsent, cardinality(v_topics));
    END IF;
  EXCEPTION WHEN OTHERS THEN
    v_problem := SQLSTATE || ' ' || SQLERRM;
  END;

  IF v_problem IS NOT NULL THEN
    PERFORM private.log_failure(
      'trigger.announce_change', 'A change was saved without telling everyone who sees it',
      jsonb_build_object('table', TG_TABLE_NAME, 'operation', TG_OP, 'error', v_problem)
    );
  END IF;

  RETURN NULL;
END;
$$;
COMMENT ON FUNCTION private.announce_change() IS 'Keep extension and private in the count: without them it cannot use the partial index of realtime.messages.';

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
  SELECT changed.id, false FROM unnest(p_changed) changed
  UNION
  SELECT person_id, false
  FROM private.active_people(ARRAY(
    SELECT id FROM private.active_admin_ids() id
    UNION
    SELECT colleague.user_id
    FROM unnest(p_changed) changed
    JOIN public.organization_members mine ON mine.user_id = changed.id AND mine.deleted_at IS NULL
    JOIN public.organizations o ON o.id = mine.organization_id AND o.deleted_at IS NULL
    JOIN public.organization_members colleague ON colleague.organization_id = o.id AND colleague.deleted_at IS NULL
    UNION
    SELECT invited.id
    FROM unnest(p_changed) changed
    JOIN public.organization_invitations i ON i.invited_by = changed.id
    JOIN public.profiles invited ON invited.email = i.email
    WHERE private.is_open(i)
    UNION
    SELECT invited.id
    FROM unnest(p_changed) changed
    JOIN public.organization_members owner
      ON owner.user_id = changed.id AND owner.org_role = 'owner' AND owner.deleted_at IS NULL
    JOIN public.organization_invitations i ON i.organization_id = owner.organization_id
    JOIN public.profiles invited ON invited.email = i.email
    WHERE private.is_open(i)
    UNION
    SELECT invited.id
    FROM unnest(p_changed) changed
    JOIN public.app_invitations i ON i.invited_by = changed.id
    JOIN public.profiles invited ON invited.email = i.email
    WHERE private.is_app_invitation_open(i)
  )) person_id;
$$;

CREATE TRIGGER announce_insert AFTER INSERT ON public.profiles
  REFERENCING NEW TABLE AS after_change FOR EACH STATEMENT EXECUTE FUNCTION private.announce_change();
CREATE TRIGGER announce_update AFTER UPDATE ON public.profiles
  REFERENCING OLD TABLE AS before_change NEW TABLE AS after_change FOR EACH STATEMENT EXECUTE FUNCTION private.announce_change();
CREATE TRIGGER announce_delete AFTER DELETE ON public.profiles
  REFERENCING OLD TABLE AS before_change FOR EACH STATEMENT EXECUTE FUNCTION private.announce_change();

CREATE FUNCTION private.who_hears_about_organizations(p_changed public.organizations[])
RETURNS TABLE(person_id uuid, is_public boolean)
LANGUAGE sql STABLE SET search_path = ''
AS $$
  SELECT person_id, false
  FROM private.active_people(ARRAY(
    SELECT m.user_id AS id
    FROM unnest(p_changed) changed
    JOIN public.organization_members m ON m.organization_id = changed.id AND m.deleted_at IS NULL
    UNION
    SELECT invited.id
    FROM unnest(p_changed) changed
    JOIN public.organization_invitations i ON i.organization_id = changed.id
    JOIN public.profiles invited ON invited.email = i.email
    WHERE private.is_open(i)
  )) person_id;
$$;

CREATE TRIGGER announce_insert AFTER INSERT ON public.organizations
  REFERENCING NEW TABLE AS after_change FOR EACH STATEMENT EXECUTE FUNCTION private.announce_change();
CREATE TRIGGER announce_update AFTER UPDATE ON public.organizations
  REFERENCING OLD TABLE AS before_change NEW TABLE AS after_change FOR EACH STATEMENT EXECUTE FUNCTION private.announce_change();
CREATE TRIGGER announce_delete AFTER DELETE ON public.organizations
  REFERENCING OLD TABLE AS before_change FOR EACH STATEMENT EXECUTE FUNCTION private.announce_change();

CREATE FUNCTION private.who_hears_about_organization_members(p_changed public.organization_members[])
RETURNS TABLE(person_id uuid, is_public boolean)
LANGUAGE sql STABLE SET search_path = ''
AS $$
  WITH changed AS (
    SELECT organization_id, user_id, org_role FROM unnest(p_changed) WHERE deleted_at IS NULL
  )
  SELECT person_id, false
  FROM private.active_people(ARRAY(
    SELECT user_id AS id FROM changed
    UNION
    SELECT user_id
    FROM public.organization_members
    WHERE organization_id = ANY (ARRAY(SELECT organization_id FROM changed)) AND deleted_at IS NULL
    UNION
    SELECT invited.id
    FROM changed
    JOIN public.organization_invitations i
      ON i.organization_id = changed.organization_id
     AND (changed.org_role = 'owner' OR i.invited_by = changed.user_id)
    JOIN public.profiles invited ON invited.email = i.email
    WHERE private.is_open(i)
  )) person_id;
$$;

CREATE TRIGGER announce_insert AFTER INSERT ON public.organization_members
  REFERENCING NEW TABLE AS after_change FOR EACH STATEMENT EXECUTE FUNCTION private.announce_change();
CREATE TRIGGER announce_update AFTER UPDATE ON public.organization_members
  REFERENCING OLD TABLE AS before_change NEW TABLE AS after_change FOR EACH STATEMENT EXECUTE FUNCTION private.announce_change();
CREATE TRIGGER announce_delete AFTER DELETE ON public.organization_members
  REFERENCING OLD TABLE AS before_change FOR EACH STATEMENT EXECUTE FUNCTION private.announce_change();

CREATE FUNCTION private.who_hears_about_organization_invitations(p_changed public.organization_invitations[])
RETURNS TABLE(person_id uuid, is_public boolean)
LANGUAGE sql STABLE SET search_path = ''
AS $$
  WITH changed AS (
    SELECT organization_id, email FROM unnest(p_changed) WHERE accepted_at IS NULL AND revoked_at IS NULL
  )
  SELECT person_id, false
  FROM private.active_people(ARRAY(
    SELECT user_id
    FROM public.organization_members
    WHERE organization_id = ANY (ARRAY(SELECT organization_id FROM changed))
      AND private.org_roles_managed_by(org_role) <> '{}' AND deleted_at IS NULL
    UNION
    SELECT invited.id FROM changed JOIN public.profiles invited ON invited.email = changed.email
  )) person_id;
$$;

CREATE TRIGGER announce_insert AFTER INSERT ON public.organization_invitations
  REFERENCING NEW TABLE AS after_change FOR EACH STATEMENT EXECUTE FUNCTION private.announce_change();
CREATE TRIGGER announce_update AFTER UPDATE ON public.organization_invitations
  REFERENCING OLD TABLE AS before_change NEW TABLE AS after_change FOR EACH STATEMENT EXECUTE FUNCTION private.announce_change();
CREATE TRIGGER announce_delete AFTER DELETE ON public.organization_invitations
  REFERENCING OLD TABLE AS before_change FOR EACH STATEMENT EXECUTE FUNCTION private.announce_change();

CREATE FUNCTION private.who_hears_about_app_settings(p_changed public.app_settings[])
RETURNS TABLE(person_id uuid, is_public boolean)
LANGUAGE sql STABLE SET search_path = ''
AS $$
  SELECT id, false FROM private.active_admin_ids() id
  UNION
  SELECT NULL, true FROM unnest(p_changed) changed WHERE changed.is_public AND changed.deleted_at IS NULL;
$$;

CREATE TRIGGER announce_insert AFTER INSERT ON public.app_settings
  REFERENCING NEW TABLE AS after_change FOR EACH STATEMENT EXECUTE FUNCTION private.announce_change();
CREATE TRIGGER announce_update AFTER UPDATE ON public.app_settings
  REFERENCING OLD TABLE AS before_change NEW TABLE AS after_change FOR EACH STATEMENT EXECUTE FUNCTION private.announce_change();
CREATE TRIGGER announce_delete AFTER DELETE ON public.app_settings
  REFERENCING OLD TABLE AS before_change FOR EACH STATEMENT EXECUTE FUNCTION private.announce_change();

CREATE FUNCTION private.who_hears_about_legal_pages(p_changed public.legal_pages[])
RETURNS TABLE(person_id uuid, is_public boolean)
LANGUAGE sql STABLE SET search_path = ''
AS $$
  SELECT id, false FROM private.active_admin_ids() id
  UNION
  SELECT NULL, true FROM unnest(p_changed) changed WHERE changed.is_published AND changed.deleted_at IS NULL;
$$;

CREATE TRIGGER announce_insert AFTER INSERT ON public.legal_pages
  REFERENCING NEW TABLE AS after_change FOR EACH STATEMENT EXECUTE FUNCTION private.announce_change();
CREATE TRIGGER announce_update AFTER UPDATE ON public.legal_pages
  REFERENCING OLD TABLE AS before_change NEW TABLE AS after_change FOR EACH STATEMENT EXECUTE FUNCTION private.announce_change();
CREATE TRIGGER announce_delete AFTER DELETE ON public.legal_pages
  REFERENCING OLD TABLE AS before_change FOR EACH STATEMENT EXECUTE FUNCTION private.announce_change();

CREATE FUNCTION private.who_hears_about_audit_logs(p_changed public.audit_logs[])
RETURNS TABLE(person_id uuid, is_public boolean)
LANGUAGE sql STABLE SET search_path = ''
AS $$
  SELECT id, false FROM private.active_admin_ids() id;
$$;

CREATE TRIGGER announce_insert AFTER INSERT ON public.audit_logs
  REFERENCING NEW TABLE AS after_change FOR EACH STATEMENT EXECUTE FUNCTION private.announce_change();
CREATE TRIGGER announce_update AFTER UPDATE ON public.audit_logs
  REFERENCING OLD TABLE AS before_change NEW TABLE AS after_change FOR EACH STATEMENT EXECUTE FUNCTION private.announce_change();
CREATE TRIGGER announce_delete AFTER DELETE ON public.audit_logs
  REFERENCING OLD TABLE AS before_change FOR EACH STATEMENT EXECUTE FUNCTION private.announce_change();

CREATE FUNCTION private.who_hears_about_email_template_versions(p_changed public.email_template_versions[])
RETURNS TABLE(person_id uuid, is_public boolean)
LANGUAGE sql STABLE SET search_path = ''
AS $$
  SELECT id, false FROM private.active_admin_ids() id;
$$;

CREATE TRIGGER announce_insert AFTER INSERT ON public.email_template_versions
  REFERENCING NEW TABLE AS after_change FOR EACH STATEMENT EXECUTE FUNCTION private.announce_change();
CREATE TRIGGER announce_update AFTER UPDATE ON public.email_template_versions
  REFERENCING OLD TABLE AS before_change NEW TABLE AS after_change FOR EACH STATEMENT EXECUTE FUNCTION private.announce_change();
CREATE TRIGGER announce_delete AFTER DELETE ON public.email_template_versions
  REFERENCING OLD TABLE AS before_change FOR EACH STATEMENT EXECUTE FUNCTION private.announce_change();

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

CREATE TRIGGER announce_insert AFTER INSERT ON public.app_invitations
  REFERENCING NEW TABLE AS after_change FOR EACH STATEMENT EXECUTE FUNCTION private.announce_change();
CREATE TRIGGER announce_update AFTER UPDATE ON public.app_invitations
  REFERENCING OLD TABLE AS before_change NEW TABLE AS after_change FOR EACH STATEMENT EXECUTE FUNCTION private.announce_change();
CREATE TRIGGER announce_delete AFTER DELETE ON public.app_invitations
  REFERENCING OLD TABLE AS before_change FOR EACH STATEMENT EXECUTE FUNCTION private.announce_change();
