CREATE TABLE public.organization_members (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  user_id         uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  org_role        text NOT NULL CONSTRAINT organization_members_org_role_check CHECK (org_role IN ('owner', 'admin', 'member')),
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  deleted_at      timestamptz,
  deleted_by      uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  CONSTRAINT organization_members_deleted_by_needs_deleted_at CHECK (deleted_by IS NULL OR deleted_at IS NOT NULL)
);

COMMENT ON TABLE public.organization_members IS 'One row per person and Organization, with one Org Role. A closed Membership keeps its row with deleted_at; coming back creates another. RLS: SELECT for current members through is_org_member(). Writes only through functions (ADR-0140).';

CREATE UNIQUE INDEX organization_members_one_current ON public.organization_members (organization_id, user_id) WHERE deleted_at IS NULL;
CREATE INDEX organization_members_user_id ON public.organization_members (user_id);

ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_members FORCE ROW LEVEL SECURITY;

CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.organization_members
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

INSERT INTO public.organization_members (organization_id, user_id, org_role, created_at, deleted_at, deleted_by)
SELECT organization_id, id, org_role, created_at, deleted_at, CASE WHEN deleted_at IS NOT NULL THEN deleted_by END
FROM public.profiles
WHERE organization_id IS NOT NULL;

CREATE FUNCTION public.current_org_role(p_org_id uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT m.org_role
  FROM public.organization_members m
  WHERE m.organization_id = p_org_id
    AND m.user_id = (SELECT auth.uid())
    AND m.deleted_at IS NULL
    AND (SELECT public.is_active_user())
$function$;

COMMENT ON FUNCTION public.current_org_role(uuid) IS 'The caller''s Org Role in one Organization, or NULL without a current Membership and an active Profile. is_org_member() and is_org_admin() read it, so this is the only place that decides.';

CREATE FUNCTION public.is_org_member(p_org_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT public.current_org_role(p_org_id) IS NOT NULL
$function$;

-- replaces is_org_admin from 20260612024824_squashed_baseline.sql
CREATE OR REPLACE FUNCTION public.is_org_admin(p_org_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT COALESCE(public.current_org_role(p_org_id) IN ('owner', 'admin'), false)
$function$;

REVOKE ALL ON FUNCTION public.current_org_role(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.is_org_member(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_org_member(uuid) TO authenticated, service_role;

REVOKE ALL ON TABLE public.organization_members FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.organization_members TO authenticated;
GRANT ALL ON TABLE public.organization_members TO service_role;

CREATE POLICY organization_members_select ON public.organization_members
  FOR SELECT TO authenticated
  USING (deleted_at IS NULL AND public.is_org_member(organization_id));

DROP POLICY organizations_select ON public.organizations;
CREATE POLICY organizations_select ON public.organizations
  FOR SELECT TO authenticated
  USING (deleted_at IS NULL AND public.is_org_member(id));

REVOKE ALL ON FUNCTION public.get_my_organization_id() FROM PUBLIC, anon, authenticated;

COMMENT ON FUNCTION public.get_my_organization_id() IS 'No longer used: a person can belong to several Organizations. Access is decided by is_org_member() and is_org_admin().';
COMMENT ON COLUMN public.profiles.organization_id IS 'No longer read or written: see organization_members.';
COMMENT ON COLUMN public.profiles.org_role IS 'No longer read or written: see organization_members.';
COMMENT ON TABLE public.organizations IS 'RLS: SELECT for current members through is_org_member(). UPDATE: no client policy, only through functions (ADR-0140). INSERT: only via the auto_create_profile trigger. DELETE: no policy by design. Soft-delete via deleted_at (RLS filters it). A person can belong to several, through organization_members (ADR-0143).';
