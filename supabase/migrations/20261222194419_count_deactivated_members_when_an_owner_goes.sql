-- replaces keep_organization_owner from 20261222192541_keep_an_owner_in_every_organization.sql
CREATE OR REPLACE FUNCTION public.keep_organization_owner()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_goes_for_good boolean := TG_OP = 'DELETE' OR NEW.deleted_at IS NOT NULL;
  v_others        record;
BEGIN
  PERFORM 1 FROM public.organizations WHERE id = OLD.organization_id FOR NO KEY UPDATE;

  SELECT count(*) AS members,
         count(*) FILTER (WHERE org_role = 'owner') AS owners,
         count(*) FILTER (WHERE deactivated_at IS NULL) AS active_members,
         count(*) FILTER (WHERE deactivated_at IS NULL AND org_role = 'owner') AS active_owners
    INTO v_others
    FROM public.profiles
   WHERE organization_id = OLD.organization_id AND id <> OLD.id AND deleted_at IS NULL;

  IF (OLD.deactivated_at IS NULL AND v_others.active_members > 0 AND v_others.active_owners = 0)
     OR (v_goes_for_good AND v_others.members > 0 AND v_others.owners = 0) THEN
    RAISE EXCEPTION 'The organization still has members and this is its only owner'
      USING ERRCODE = 'ORG01';
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$function$;

COMMENT ON FUNCTION public.keep_organization_owner() IS 'Refuses with ORG01 what would leave active members without an active owner. An owner who is deleted, hard or soft, cannot come back, so then deactivated members count too: one of them could be reactivated into an organization without owner. Locks the organization first, like update_member_role, so two owners who leave at once are counted one after the other.';

DROP TRIGGER keep_organization_owner_on_delete ON public.profiles;
CREATE TRIGGER keep_organization_owner_on_delete
  BEFORE DELETE ON public.profiles
  FOR EACH ROW
  WHEN (OLD.org_role = 'owner' AND OLD.deleted_at IS NULL)
  EXECUTE FUNCTION public.keep_organization_owner();

DROP TRIGGER keep_organization_owner_on_deactivate ON public.profiles;
CREATE TRIGGER keep_organization_owner_on_deactivate
  BEFORE UPDATE OF deactivated_at, deleted_at ON public.profiles
  FOR EACH ROW
  WHEN (
    OLD.org_role = 'owner' AND OLD.deleted_at IS NULL
    AND (NEW.deleted_at IS NOT NULL OR (OLD.deactivated_at IS NULL AND NEW.deactivated_at IS NOT NULL))
  )
  EXECUTE FUNCTION public.keep_organization_owner();
