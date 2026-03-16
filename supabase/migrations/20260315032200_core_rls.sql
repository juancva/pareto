-- ============================================================
-- Phase 1A-3: RLS Policies
-- Enables Row Level Security on all 5 core tables and creates
-- helper functions for organization isolation + role-based access.
-- Risk: SAFE (additive — policies and functions only)
-- ============================================================

-- ============================================================
-- Helper functions
-- SECURITY DEFINER with restricted search_path to prevent
-- search_path injection. STABLE for query-planner caching.
-- ============================================================

-- Returns the current user's organization_id from their profile
CREATE OR REPLACE FUNCTION public.get_my_organization_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
  SELECT organization_id
  FROM public.profiles
  WHERE id = (SELECT auth.uid())
$$;

COMMENT ON FUNCTION public.get_my_organization_id() IS
  'Returns organization_id for the current authenticated user. Used in RLS policies for org isolation.';

GRANT EXECUTE ON FUNCTION public.get_my_organization_id() TO authenticated;

-- Checks if the current user is an app-level admin (profiles.role = 'admin')
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
  SELECT COALESCE(
    (SELECT role = 'admin'
     FROM public.profiles
     WHERE id = (SELECT auth.uid())
       AND deleted_at IS NULL),
    false
  )
$$;

COMMENT ON FUNCTION public.is_admin() IS
  'Returns true if current user has app-level admin role. Used in RLS policies for admin-only operations.';

GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

-- Checks if the current user has admin or owner org-level role in a specific organization
CREATE OR REPLACE FUNCTION public.is_org_admin(p_org_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    WHERE ur.user_id = (SELECT auth.uid())
      AND ur.organization_id = p_org_id
      AND r.slug IN ('admin', 'owner')
      AND ur.deleted_at IS NULL
      AND r.deleted_at IS NULL
  )
$$;

COMMENT ON FUNCTION public.is_org_admin(uuid) IS
  'Returns true if current user has admin or owner org-level role in the given organization.';

GRANT EXECUTE ON FUNCTION public.is_org_admin(uuid) TO authenticated;

-- ============================================================
-- Enable RLS on all 5 core tables
-- ============================================================

ALTER TABLE profiles       ENABLE ROW LEVEL SECURITY;
ALTER TABLE organizations  ENABLE ROW LEVEL SECURITY;
ALTER TABLE roles          ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_roles     ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_settings   ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- profiles — users see own profile or same-org profiles
-- No INSERT policy: profiles are created by auto_create_profile trigger
-- No DELETE policy: soft delete via UPDATE
-- ============================================================

CREATE POLICY "profiles_select" ON profiles
  FOR SELECT TO authenticated
  USING (
    (id = (SELECT auth.uid()) AND deleted_at IS NULL)
    OR (
      organization_id = (SELECT public.get_my_organization_id())
      AND deleted_at IS NULL
    )
  );

-- Users can only update their own profile
CREATE POLICY "profiles_update" ON profiles
  FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()))
  WITH CHECK (id = (SELECT auth.uid()));

-- ============================================================
-- organizations — users see own org, org admins can update
-- No INSERT policy for now (org creation is a future feature)
-- No DELETE policy (soft delete via UPDATE)
-- ============================================================

CREATE POLICY "organizations_select" ON organizations
  FOR SELECT TO authenticated
  USING (
    id = (SELECT public.get_my_organization_id())
    AND deleted_at IS NULL
  );

-- Org admin update, scoped to own organization
CREATE POLICY "organizations_update" ON organizations
  FOR UPDATE TO authenticated
  USING (
    id = (SELECT public.get_my_organization_id())
    AND (SELECT public.is_org_admin(id))
  )
  WITH CHECK (
    id = (SELECT public.get_my_organization_id())
    AND (SELECT public.is_org_admin(id))
  );

-- ============================================================
-- roles — global table, all authenticated can read,
-- app admin only for writes
-- No DELETE policy (soft delete via UPDATE)
-- ============================================================

CREATE POLICY "roles_select" ON roles
  FOR SELECT TO authenticated
  USING (deleted_at IS NULL);

-- INSERT/UPDATE parity: app admin only
CREATE POLICY "roles_insert" ON roles
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY "roles_update" ON roles
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

-- ============================================================
-- user_roles — same-org visibility, org admin writes
-- DELETE allowed for org admins (role unassignment)
-- ============================================================

CREATE POLICY "user_roles_select" ON user_roles
  FOR SELECT TO authenticated
  USING (
    organization_id = (SELECT public.get_my_organization_id())
    AND deleted_at IS NULL
  );

-- INSERT/UPDATE/DELETE parity: org admin for the target organization
CREATE POLICY "user_roles_insert" ON user_roles
  FOR INSERT TO authenticated
  WITH CHECK (
    organization_id = (SELECT public.get_my_organization_id())
    AND (SELECT public.is_org_admin(organization_id))
  );

CREATE POLICY "user_roles_update" ON user_roles
  FOR UPDATE TO authenticated
  USING (
    organization_id = (SELECT public.get_my_organization_id())
    AND (SELECT public.is_org_admin(organization_id))
  )
  WITH CHECK (
    organization_id = (SELECT public.get_my_organization_id())
    AND (SELECT public.is_org_admin(organization_id))
  );

CREATE POLICY "user_roles_delete" ON user_roles
  FOR DELETE TO authenticated
  USING (
    organization_id = (SELECT public.get_my_organization_id())
    AND (SELECT public.is_org_admin(organization_id))
  );

-- ============================================================
-- app_settings — global table, public settings readable by
-- anon + authenticated, all settings readable by admin.
-- No DELETE policy (soft delete via UPDATE)
-- ============================================================

CREATE POLICY "app_settings_select_public" ON app_settings
  FOR SELECT TO anon, authenticated
  USING (is_public = true AND deleted_at IS NULL);

CREATE POLICY "app_settings_select_admin" ON app_settings
  FOR SELECT TO authenticated
  USING ((SELECT public.is_admin()) AND deleted_at IS NULL);

-- INSERT/UPDATE parity: app admin only
CREATE POLICY "app_settings_insert" ON app_settings
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_admin()));

CREATE POLICY "app_settings_update" ON app_settings
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

-- ============================================================
-- protect_profile_fields() — prevent users from changing
-- sensitive fields via direct PostgREST UPDATE.
-- Service role (admin operations) is exempt.
-- ============================================================
CREATE OR REPLACE FUNCTION public.protect_profile_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_temp, pg_catalog, public
AS $$
BEGIN
  -- Allow service_role to change anything (admin operations)
  IF current_setting('role', true) = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role THEN
    RAISE EXCEPTION 'Cannot change role'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.organization_id IS DISTINCT FROM OLD.organization_id THEN
    RAISE EXCEPTION 'Cannot change organization_id'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.is_active IS DISTINCT FROM OLD.is_active THEN
    RAISE EXCEPTION 'Cannot change is_active'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.onboarding_completed_at IS DISTINCT FROM OLD.onboarding_completed_at THEN
    RAISE EXCEPTION 'Cannot change onboarding_completed_at'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.protect_profile_fields() IS
  'Prevents non-service-role callers from modifying role, organization_id, is_active, or onboarding_completed_at on profiles.';

CREATE TRIGGER protect_profile_fields
  BEFORE UPDATE ON profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_profile_fields();

-- ============================================================
-- Rollback
-- ============================================================
-- DROP TRIGGER IF EXISTS protect_profile_fields ON profiles;
-- DROP FUNCTION IF EXISTS public.protect_profile_fields();
-- DROP POLICY IF EXISTS "profiles_select" ON profiles;
-- DROP POLICY IF EXISTS "profiles_update" ON profiles;
-- DROP POLICY IF EXISTS "organizations_select" ON organizations;
-- DROP POLICY IF EXISTS "organizations_update" ON organizations;
-- DROP POLICY IF EXISTS "roles_select" ON roles;
-- DROP POLICY IF EXISTS "roles_insert" ON roles;
-- DROP POLICY IF EXISTS "roles_update" ON roles;
-- DROP POLICY IF EXISTS "user_roles_select" ON user_roles;
-- DROP POLICY IF EXISTS "user_roles_insert" ON user_roles;
-- DROP POLICY IF EXISTS "user_roles_update" ON user_roles;
-- DROP POLICY IF EXISTS "user_roles_delete" ON user_roles;
-- DROP POLICY IF EXISTS "app_settings_select_public" ON app_settings;
-- DROP POLICY IF EXISTS "app_settings_select_admin" ON app_settings;
-- DROP POLICY IF EXISTS "app_settings_insert" ON app_settings;
-- DROP POLICY IF EXISTS "app_settings_update" ON app_settings;
-- ALTER TABLE profiles DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE organizations DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE roles DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE user_roles DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE app_settings DISABLE ROW LEVEL SECURITY;
-- DROP FUNCTION IF EXISTS public.is_org_admin(uuid);
-- DROP FUNCTION IF EXISTS public.is_admin();
-- DROP FUNCTION IF EXISTS public.get_my_organization_id();
