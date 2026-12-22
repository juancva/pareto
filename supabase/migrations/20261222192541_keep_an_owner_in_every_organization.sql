CREATE FUNCTION public.keep_organization_owner()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  PERFORM 1 FROM public.organizations WHERE id = OLD.organization_id FOR NO KEY UPDATE;

  IF EXISTS (
    SELECT 1 FROM public.profiles
    WHERE organization_id = OLD.organization_id AND id <> OLD.id
      AND deactivated_at IS NULL AND deleted_at IS NULL
  ) AND NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE organization_id = OLD.organization_id AND id <> OLD.id
      AND deactivated_at IS NULL AND deleted_at IS NULL
      AND org_role = 'owner'
  ) THEN
    RAISE EXCEPTION 'The organization still has members and this is its only owner'
      USING ERRCODE = 'ORG01';
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$function$;

REVOKE ALL ON FUNCTION public.keep_organization_owner() FROM PUBLIC, anon, authenticated;

COMMENT ON FUNCTION public.keep_organization_owner() IS 'Refuses with ORG01 to delete or deactivate the only active owner of an organization that has other active members. Locks the organization first, like update_member_role, so two owners who leave at once are counted one after the other.';

CREATE TRIGGER keep_organization_owner_on_delete
  BEFORE DELETE ON public.profiles
  FOR EACH ROW
  WHEN (OLD.org_role = 'owner' AND OLD.deactivated_at IS NULL AND OLD.deleted_at IS NULL)
  EXECUTE FUNCTION public.keep_organization_owner();

CREATE TRIGGER keep_organization_owner_on_deactivate
  BEFORE UPDATE OF deactivated_at, deleted_at ON public.profiles
  FOR EACH ROW
  WHEN (
    OLD.org_role = 'owner' AND OLD.deactivated_at IS NULL AND OLD.deleted_at IS NULL
    AND (NEW.deactivated_at IS NOT NULL OR NEW.deleted_at IS NOT NULL)
  )
  EXECUTE FUNCTION public.keep_organization_owner();
