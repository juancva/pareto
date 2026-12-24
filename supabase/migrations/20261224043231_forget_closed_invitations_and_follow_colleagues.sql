CREATE FUNCTION public.purge_organization_invitations()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_deleted integer;
BEGIN
  PERFORM public.assert_internal_role(true);
  DELETE FROM public.organization_invitations
  WHERE COALESCE(accepted_at, revoked_at, expires_at) < now() - interval '90 days';
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$function$;

COMMENT ON FUNCTION public.purge_organization_invitations() IS 'Retention: deletes invitations 90 days after they were answered, withdrawn or expired, because each keeps the address of someone who may have no account (ADR-0122). The Audit Log keeps the evidence, without the address.';

REVOKE ALL ON FUNCTION public.purge_organization_invitations() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_organization_invitations() TO service_role;

DO $$
BEGIN
  IF to_regnamespace('cron') IS NULL THEN
    RAISE NOTICE 'pg_cron is not installed: the purge of invitations is NOT scheduled.';
    RETURN;
  END IF;

  PERFORM cron.schedule('purge-organization-invitations', '0 4 * * *', 'SELECT public.purge_organization_invitations()');
END $$;

DROP TRIGGER broadcast_organization_change ON public.organization_invitations;
CREATE TRIGGER broadcast_organization_change
  AFTER INSERT OR UPDATE ON public.organization_invitations
  FOR EACH ROW EXECUTE FUNCTION public.broadcast_organization_change();

CREATE FUNCTION public.broadcast_colleague_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  PERFORM realtime.send(
    jsonb_build_object('event', 'organizations_changed'),
    'organizations_changed',
    'user:' || person.id || ':profile',
    true
  )
  FROM public.profiles person
  WHERE person.is_active
    AND person.id IN (
      SELECT colleague.user_id
      FROM after_change
      JOIN before_change ON before_change.id = after_change.id
      JOIN public.organization_members mine ON mine.user_id = after_change.id AND mine.deleted_at IS NULL
      JOIN public.organization_members colleague
        ON colleague.organization_id = mine.organization_id AND colleague.deleted_at IS NULL
      WHERE (before_change.first_name, before_change.last_name, before_change.email,
             before_change.avatar_url, before_change.is_active)
        IS DISTINCT FROM
            (after_change.first_name, after_change.last_name, after_change.email,
             after_change.avatar_url, after_change.is_active)
    );

  RETURN NULL;
END;
$function$;

COMMENT ON FUNCTION public.broadcast_colleague_change() IS 'Tells everyone who shares an Organization with this person to read its people again. Like broadcast_organization_change, it carries no data and uses each person''s own topic. It runs once per statement, so a change to many people sends each colleague one notice. Consumer: useRealtimeOrganizations. Topic ACL: "Profile topic owner only".';

REVOKE ALL ON FUNCTION public.broadcast_colleague_change() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER broadcast_colleague_change
  AFTER UPDATE ON public.profiles
  REFERENCING OLD TABLE AS before_change NEW TABLE AS after_change
  FOR EACH STATEMENT EXECUTE FUNCTION public.broadcast_colleague_change();
