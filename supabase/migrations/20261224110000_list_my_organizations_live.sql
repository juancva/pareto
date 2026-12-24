CREATE FUNCTION public.get_my_organizations()
 RETURNS json
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT COALESCE(
    json_agg(
      json_build_object('id', o.id, 'name', o.name, 'org_role', mine.org_role)
      ORDER BY lower(o.name), o.id
    ),
    '[]'::json
  )
  FROM public.my_memberships() mine
  JOIN public.organizations o ON o.id = mine.organization_id;
$function$;

COMMENT ON FUNCTION public.get_my_organizations() IS 'The Organizations the caller currently belongs to, with their Org Role in each. Consumer: useMyOrganizations.';

REVOKE ALL ON FUNCTION public.get_my_organizations() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_organizations() TO authenticated, service_role;

CREATE FUNCTION public.broadcast_organization_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_row             jsonb := to_jsonb(COALESCE(NEW, OLD));
  v_organization_id uuid := COALESCE(v_row->>'organization_id', v_row->>'id')::uuid;
BEGIN
  PERFORM realtime.send(
    jsonb_build_object('event', 'organizations_changed'),
    'organizations_changed',
    'user:' || person.id || ':profile',
    true
  )
  FROM (
    SELECT p.id
    FROM public.organization_members m
    JOIN public.profiles p ON p.id = m.user_id AND p.is_active
    WHERE m.organization_id = v_organization_id AND m.deleted_at IS NULL
    UNION
    SELECT (v_row->>'user_id')::uuid WHERE v_row ? 'user_id'
  ) person;

  RETURN NULL;
END;
$function$;

COMMENT ON FUNCTION public.broadcast_organization_change() IS 'Tells every current member, and the person who just left, to read their Organizations again. It carries no data: an open channel keeps receiving until the session renews. It uses each person''s own topic, so losing a Membership leaves no Organization topic open. Consumer: useMyOrganizations. Topic ACL: "Profile topic owner only".';

REVOKE ALL ON FUNCTION public.broadcast_organization_change() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER broadcast_organization_change
  AFTER UPDATE OF name, deleted_at ON public.organizations
  FOR EACH ROW
  WHEN (OLD.name IS DISTINCT FROM NEW.name OR OLD.deleted_at IS DISTINCT FROM NEW.deleted_at)
  EXECUTE FUNCTION public.broadcast_organization_change();

CREATE TRIGGER broadcast_organization_change
  AFTER INSERT OR DELETE OR UPDATE OF org_role, deleted_at ON public.organization_members
  FOR EACH ROW EXECUTE FUNCTION public.broadcast_organization_change();

COMMENT ON TABLE public.organizations IS 'RLS: SELECT for current members through my_memberships(). UPDATE: no client policy, only through functions (ADR-0140). INSERT: only via open_my_organization(). DELETE: no policy by design. Soft-delete via deleted_at (RLS filters it). A person can belong to several, through organization_members (ADR-0143).';
