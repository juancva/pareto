BEGIN;

LOCK TABLE public.organizations, public.profiles, public.organization_members IN SHARE ROW EXCLUSIVE MODE;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.organization_id IS NOT NULL
      AND NOT EXISTS (
        SELECT 1
        FROM public.organization_members m
        WHERE m.user_id = p.id AND m.organization_id = p.organization_id
      )
  ) THEN
    RAISE EXCEPTION 'A profile names an organization that organization_members does not have for that person. Copy it there first.';
  END IF;
END;
$$;

-- replaces protect_profile_fields from 20261222173733_let_user_deletion_clear_references.sql
CREATE OR REPLACE FUNCTION public.protect_profile_fields()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_allowed text[] := COALESCE(
    pg_catalog.string_to_array(
      NULLIF(pg_catalog.current_setting('app.bypass_columns', true), ''),
      ','
    ),
    '{}'::text[]
  );
BEGIN
  IF pg_catalog.current_setting('role', true) = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF public.only_unlinks_deleted_users(
       pg_catalog.to_jsonb(OLD), pg_catalog.to_jsonb(NEW),
       ARRAY['created_by', 'updated_by', 'deactivated_by', 'deleted_by']
     ) THEN
    RETURN NEW;
  END IF;

  IF NEW.email IS DISTINCT FROM OLD.email
     AND NOT ('email' = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Cannot change email via direct update'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.app_role IS DISTINCT FROM OLD.app_role
     AND NOT ('app_role' = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Cannot change app_role'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.is_active IS DISTINCT FROM OLD.is_active
     AND NOT ('is_active' = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Cannot change is_active'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.deactivated_at IS DISTINCT FROM OLD.deactivated_at
     AND NOT ('deactivated_at' = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Cannot change deactivated_at'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.deactivated_by IS DISTINCT FROM OLD.deactivated_by
     AND NOT ('deactivated_by' = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Cannot change deactivated_by'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.deleted_at IS DISTINCT FROM OLD.deleted_at
     AND NOT ('deleted_at' = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Cannot change deleted_at'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.deleted_by IS DISTINCT FROM OLD.deleted_by
     AND NOT ('deleted_by' = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Cannot change deleted_by'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.created_at IS DISTINCT FROM OLD.created_at
     AND NOT ('created_at' = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Cannot change created_at'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.created_by IS DISTINCT FROM OLD.created_by
     AND NOT ('created_by' = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Cannot change created_by'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$function$;

-- replaces open_my_organization from 20261224000753_open_an_organization_on_the_first_visit.sql
CREATE OR REPLACE FUNCTION public.open_my_organization(p_last_visited uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_uid    uuid := public.require_active_user();
  v_org_id uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.organization_members WHERE user_id = v_uid) THEN
    PERFORM 1 FROM public.profiles WHERE id = v_uid FOR UPDATE;
    PERFORM public.require_active_user();

    IF NOT EXISTS (SELECT 1 FROM public.organization_members WHERE user_id = v_uid) THEN
      INSERT INTO public.organizations (name, created_by, updated_by)
      SELECT
        LEFT(COALESCE(NULLIF(TRIM(first_name), ''), split_part(email, '@', 1)), 85) || '''s organization',
        id,
        id
      FROM public.profiles
      WHERE id = v_uid
      RETURNING id INTO v_org_id;

      INSERT INTO public.organization_members (organization_id, user_id, org_role)
      VALUES (v_org_id, v_uid, 'owner');
    END IF;
  END IF;

  RETURN (
    SELECT o.id
    FROM public.my_memberships() mine
    JOIN public.organizations o ON o.id = mine.organization_id
    ORDER BY o.id IS NOT DISTINCT FROM p_last_visited DESC, o.created_at, o.id
    LIMIT 1
  );
END;
$function$;

-- replaces update_organization_name from 20261223180000_let_a_person_belong_to_several_organizations.sql
CREATE OR REPLACE FUNCTION public.update_organization_name(p_org_id uuid, p_name text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_result json;
BEGIN
  IF public.lock_organization_as_member(p_org_id) NOT IN ('owner', 'admin') THEN
    RAISE EXCEPTION 'Org admin access required' USING ERRCODE = '42501';
  END IF;

  p_name := NULLIF(TRIM(p_name), '');
  IF p_name IS NULL OR length(p_name) < 2 OR length(p_name) > 100 THEN
    RAISE EXCEPTION 'Organization name must be between 2 and 100 characters'
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.organizations
  SET name = p_name,
      updated_at = now(),
      updated_by = (SELECT auth.uid())
  WHERE id = p_org_id
    AND deleted_at IS NULL
  RETURNING json_build_object('id', id, 'name', name) INTO v_result;

  IF v_result IS NULL THEN
    RAISE EXCEPTION 'Organization not found' USING ERRCODE = 'P0002';
  END IF;

  RETURN v_result;
END;
$function$;

ALTER TABLE public.profiles
  DROP COLUMN organization_id,
  DROP COLUMN org_role;

ALTER TABLE public.organizations
  DROP COLUMN slug,
  DROP COLUMN is_name_custom;

COMMIT;
