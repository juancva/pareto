-- replaces auto_create_profile from 20260612024824_squashed_baseline.sql
CREATE OR REPLACE FUNCTION "public"."auto_create_profile"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_org_id       uuid;
  v_display_name text;
BEGIN
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = NEW.id) THEN
    RETURN NEW;
  END IF;

  v_display_name := LEFT(TRIM(COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data->>'first_name'), ''),
    split_part(NEW.email, '@', 1)
  )), 85);

  INSERT INTO public.organizations (name, slug, is_name_custom, created_by, updated_by)
  VALUES (
    v_display_name || '''s organization',
    'org-' || gen_random_uuid()::text,
    false,
    NEW.id,
    NEW.id
  )
  RETURNING id INTO v_org_id;

  INSERT INTO public.profiles (id, email, first_name, last_name, organization_id, app_role, org_role, created_by, updated_by)
  VALUES (
    NEW.id,
    NEW.email,
    NULLIF(TRIM(NEW.raw_user_meta_data->>'first_name'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data->>'last_name'), ''),
    v_org_id,
    'standard',
    'owner',
    NEW.id,
    NEW.id
  );

  RETURN NEW;

EXCEPTION WHEN OTHERS THEN
  RAISE LOG 'auto_create_profile failed: user_id=% sqlstate=%', NEW.id, SQLSTATE;
  RAISE EXCEPTION 'Could not create the profile' USING ERRCODE = SQLSTATE;
END;
$$;

COMMENT ON FUNCTION public.auto_create_profile() IS 'Auto-creates organization and profile with owner role when a new auth.users row is inserted. Idempotent (front-guards on existing profile). On failure it writes the user id and SQLSTATE to the Postgres log, which survives the rollback, and raises an error without the row, whose personal data would reach the log, so no auth user exists without a profile.';
