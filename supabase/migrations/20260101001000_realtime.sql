CREATE POLICY "Public topic everyone" ON realtime.messages FOR SELECT TO anon, authenticated
  USING (realtime.topic() = 'public');
CREATE POLICY "Profile topic owner only" ON realtime.messages FOR SELECT TO authenticated
  USING (realtime.topic() = 'user:' || (SELECT public.get_my_actor_id())::text || ':profile');

CREATE FUNCTION public.announce_change()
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
       CROSS JOIN LATERAL public.%3$I(changed.list) hears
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
$$;
COMMENT ON FUNCTION public.announce_change() IS 'The only sender of change notices. Asks who_hears_about_<table>() over the rows before and after a statement and sends each person, or the topic public, one notice with the table name. It has no list of columns, so a new one is announced too. A failure is written to system_logs and never cancels the save; it writes there directly because log_event() refuses a signed-in user, also from a trigger. realtime.send() hides its own errors, so the messages are counted: by the id of this announcement, and from the start of the transaction because a version of Realtime may stamp them with it. extension and private make the count use the index of realtime.messages. Topic ACL: "Profile topic owner only" and "Public topic everyone".';

CREATE FUNCTION public.who_hears_about_profiles(p_changed public.profiles[])
RETURNS TABLE(person_id uuid, is_public boolean)
LANGUAGE sql STABLE SET search_path = ''
AS $$
  SELECT changed.id, false FROM unnest(p_changed) changed
  UNION
  SELECT person.id, false
  FROM (
    SELECT id FROM public.profiles WHERE app_role = 'admin'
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
    WHERE i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.expires_at > now()
    UNION
    SELECT invited.id
    FROM unnest(p_changed) changed
    JOIN public.organization_members owner
      ON owner.user_id = changed.id AND owner.org_role = 'owner' AND owner.deleted_at IS NULL
    JOIN public.organization_invitations i ON i.organization_id = owner.organization_id
    JOIN public.profiles invited ON invited.email = i.email
    WHERE i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.expires_at > now()
  ) recipient
  JOIN public.profiles person ON person.id = recipient.id AND person.is_active AND person.deleted_at IS NULL;
$$;
COMMENT ON FUNCTION public.who_hears_about_profiles(public.profiles[]) IS 'The person, even when deactivated, their colleagues, App Admins, and the people whose open invitation depends on them as its sender or as an Owner.';

CREATE TRIGGER announce_insert AFTER INSERT ON public.profiles
  REFERENCING NEW TABLE AS after_change FOR EACH STATEMENT EXECUTE FUNCTION public.announce_change();
CREATE TRIGGER announce_update AFTER UPDATE ON public.profiles
  REFERENCING OLD TABLE AS before_change NEW TABLE AS after_change FOR EACH STATEMENT EXECUTE FUNCTION public.announce_change();
CREATE TRIGGER announce_delete AFTER DELETE ON public.profiles
  REFERENCING OLD TABLE AS before_change FOR EACH STATEMENT EXECUTE FUNCTION public.announce_change();

CREATE FUNCTION public.who_hears_about_organizations(p_changed public.organizations[])
RETURNS TABLE(person_id uuid, is_public boolean)
LANGUAGE sql STABLE SET search_path = ''
AS $$
  SELECT person.id, false
  FROM (
    SELECT m.user_id AS id
    FROM unnest(p_changed) changed
    JOIN public.organization_members m ON m.organization_id = changed.id AND m.deleted_at IS NULL
    UNION
    SELECT invited.id
    FROM unnest(p_changed) changed
    JOIN public.organization_invitations i ON i.organization_id = changed.id
    JOIN public.profiles invited ON invited.email = i.email
    WHERE i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.expires_at > now()
  ) recipient
  JOIN public.profiles person ON person.id = recipient.id AND person.is_active AND person.deleted_at IS NULL;
$$;
COMMENT ON FUNCTION public.who_hears_about_organizations(public.organizations[]) IS 'Its Members and the people with an open invitation to it. When it is deleted for good, its Memberships and invitations announce instead.';

CREATE TRIGGER announce_insert AFTER INSERT ON public.organizations
  REFERENCING NEW TABLE AS after_change FOR EACH STATEMENT EXECUTE FUNCTION public.announce_change();
CREATE TRIGGER announce_update AFTER UPDATE ON public.organizations
  REFERENCING OLD TABLE AS before_change NEW TABLE AS after_change FOR EACH STATEMENT EXECUTE FUNCTION public.announce_change();
CREATE TRIGGER announce_delete AFTER DELETE ON public.organizations
  REFERENCING OLD TABLE AS before_change FOR EACH STATEMENT EXECUTE FUNCTION public.announce_change();

CREATE FUNCTION public.who_hears_about_organization_members(p_changed public.organization_members[])
RETURNS TABLE(person_id uuid, is_public boolean)
LANGUAGE sql STABLE SET search_path = ''
AS $$
  WITH changed AS (
    SELECT organization_id, user_id, org_role FROM unnest(p_changed) WHERE deleted_at IS NULL
  )
  SELECT person.id, false
  FROM (
    SELECT user_id AS id FROM changed
    UNION
    SELECT m.user_id
    FROM changed
    JOIN public.organization_members m ON m.organization_id = changed.organization_id AND m.deleted_at IS NULL
    UNION
    SELECT invited.id
    FROM changed
    JOIN public.organization_invitations i
      ON i.organization_id = changed.organization_id
     AND (changed.org_role = 'owner' OR i.invited_by = changed.user_id)
    JOIN public.profiles invited ON invited.email = i.email
    WHERE i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.expires_at > now()
  ) recipient
  JOIN public.profiles person ON person.id = recipient.id AND person.is_active AND person.deleted_at IS NULL;
$$;
COMMENT ON FUNCTION public.who_hears_about_organization_members(public.organization_members[]) IS 'The Members, whoever joins or leaves, and the people whose open invitation depends on this Member as its sender or as an Owner. A Membership that had already ended reaches nobody.';

CREATE TRIGGER announce_insert AFTER INSERT ON public.organization_members
  REFERENCING NEW TABLE AS after_change FOR EACH STATEMENT EXECUTE FUNCTION public.announce_change();
CREATE TRIGGER announce_update AFTER UPDATE ON public.organization_members
  REFERENCING OLD TABLE AS before_change NEW TABLE AS after_change FOR EACH STATEMENT EXECUTE FUNCTION public.announce_change();
CREATE TRIGGER announce_delete AFTER DELETE ON public.organization_members
  REFERENCING OLD TABLE AS before_change FOR EACH STATEMENT EXECUTE FUNCTION public.announce_change();

CREATE FUNCTION public.who_hears_about_organization_invitations(p_changed public.organization_invitations[])
RETURNS TABLE(person_id uuid, is_public boolean)
LANGUAGE sql STABLE SET search_path = ''
AS $$
  WITH changed AS (
    SELECT organization_id, email FROM unnest(p_changed) WHERE accepted_at IS NULL AND revoked_at IS NULL
  )
  SELECT person.id, false
  FROM (
    SELECT m.user_id AS id
    FROM changed
    JOIN public.organization_members m
      ON m.organization_id = changed.organization_id AND public.org_roles_managed_by(m.org_role) <> '{}' AND m.deleted_at IS NULL
    UNION
    SELECT invited.id FROM changed JOIN public.profiles invited ON invited.email = changed.email
  ) recipient
  JOIN public.profiles person ON person.id = recipient.id AND person.is_active AND person.deleted_at IS NULL;
$$;
COMMENT ON FUNCTION public.who_hears_about_organization_invitations(public.organization_invitations[]) IS 'The Owners and Org Admins, who manage invitations, and the invited person. No other Member. An invitation that was already answered or revoked reaches nobody.';

CREATE TRIGGER announce_insert AFTER INSERT ON public.organization_invitations
  REFERENCING NEW TABLE AS after_change FOR EACH STATEMENT EXECUTE FUNCTION public.announce_change();
CREATE TRIGGER announce_update AFTER UPDATE ON public.organization_invitations
  REFERENCING OLD TABLE AS before_change NEW TABLE AS after_change FOR EACH STATEMENT EXECUTE FUNCTION public.announce_change();
CREATE TRIGGER announce_delete AFTER DELETE ON public.organization_invitations
  REFERENCING OLD TABLE AS before_change FOR EACH STATEMENT EXECUTE FUNCTION public.announce_change();

CREATE FUNCTION public.who_hears_about_app_settings(p_changed public.app_settings[])
RETURNS TABLE(person_id uuid, is_public boolean)
LANGUAGE sql STABLE SET search_path = ''
AS $$
  SELECT id, false FROM public.profiles WHERE app_role = 'admin' AND is_active AND deleted_at IS NULL
  UNION
  SELECT NULL, true FROM unnest(p_changed) changed WHERE changed.is_public AND changed.deleted_at IS NULL;
$$;
COMMENT ON FUNCTION public.who_hears_about_app_settings(public.app_settings[]) IS 'App Admins, and everyone when the setting was or becomes public.';

CREATE TRIGGER announce_insert AFTER INSERT ON public.app_settings
  REFERENCING NEW TABLE AS after_change FOR EACH STATEMENT EXECUTE FUNCTION public.announce_change();
CREATE TRIGGER announce_update AFTER UPDATE ON public.app_settings
  REFERENCING OLD TABLE AS before_change NEW TABLE AS after_change FOR EACH STATEMENT EXECUTE FUNCTION public.announce_change();
CREATE TRIGGER announce_delete AFTER DELETE ON public.app_settings
  REFERENCING OLD TABLE AS before_change FOR EACH STATEMENT EXECUTE FUNCTION public.announce_change();

CREATE FUNCTION public.who_hears_about_legal_pages(p_changed public.legal_pages[])
RETURNS TABLE(person_id uuid, is_public boolean)
LANGUAGE sql STABLE SET search_path = ''
AS $$
  SELECT id, false FROM public.profiles WHERE app_role = 'admin' AND is_active AND deleted_at IS NULL
  UNION
  SELECT NULL, true FROM unnest(p_changed) changed WHERE changed.is_published AND changed.deleted_at IS NULL;
$$;
COMMENT ON FUNCTION public.who_hears_about_legal_pages(public.legal_pages[]) IS 'App Admins, and everyone when the page was or becomes published.';

CREATE TRIGGER announce_insert AFTER INSERT ON public.legal_pages
  REFERENCING NEW TABLE AS after_change FOR EACH STATEMENT EXECUTE FUNCTION public.announce_change();
CREATE TRIGGER announce_update AFTER UPDATE ON public.legal_pages
  REFERENCING OLD TABLE AS before_change NEW TABLE AS after_change FOR EACH STATEMENT EXECUTE FUNCTION public.announce_change();
CREATE TRIGGER announce_delete AFTER DELETE ON public.legal_pages
  REFERENCING OLD TABLE AS before_change FOR EACH STATEMENT EXECUTE FUNCTION public.announce_change();

CREATE FUNCTION public.who_hears_about_audit_logs(p_changed public.audit_logs[])
RETURNS TABLE(person_id uuid, is_public boolean)
LANGUAGE sql STABLE SET search_path = ''
AS $$
  SELECT id, false FROM public.profiles WHERE app_role = 'admin' AND is_active AND deleted_at IS NULL;
$$;
COMMENT ON FUNCTION public.who_hears_about_audit_logs(public.audit_logs[]) IS 'App Admins.';

CREATE TRIGGER announce_insert AFTER INSERT ON public.audit_logs
  REFERENCING NEW TABLE AS after_change FOR EACH STATEMENT EXECUTE FUNCTION public.announce_change();
CREATE TRIGGER announce_update AFTER UPDATE ON public.audit_logs
  REFERENCING OLD TABLE AS before_change NEW TABLE AS after_change FOR EACH STATEMENT EXECUTE FUNCTION public.announce_change();
CREATE TRIGGER announce_delete AFTER DELETE ON public.audit_logs
  REFERENCING OLD TABLE AS before_change FOR EACH STATEMENT EXECUTE FUNCTION public.announce_change();
