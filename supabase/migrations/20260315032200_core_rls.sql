-- ============================================================
-- Phase 1A-3: RLS Policies
-- Enables Row Level Security on all 5 core tables and creates
-- helper functions for tenant isolation + role-based access.
-- Risk: SAFE (additive — policies and functions only)
-- ADR: docs/decisions/0011-rls-strategy.md
-- ============================================================

-- ============================================================
-- Helper functions
-- SECURITY DEFINER with restricted search_path to prevent
-- search_path injection. STABLE for query-planner caching.
-- ============================================================

-- Returns the current user's tenant_id from their profile
CREATE OR REPLACE FUNCTION public.get_my_tenant_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
  SELECT tenant_id
  FROM public.profiles
  WHERE id = (SELECT auth.uid())
$$;

COMMENT ON FUNCTION public.get_my_tenant_id() IS
  'Returns tenant_id for the current authenticated user. Used in RLS policies for tenant isolation.';

GRANT EXECUTE ON FUNCTION public.get_my_tenant_id() TO authenticated;

-- Checks if the current user has the admin role in their tenant
CREATE OR REPLACE FUNCTION public.is_admin()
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
      AND r.name = 'admin'
      AND ur.deleted_at IS NULL
      AND r.deleted_at IS NULL
  )
$$;

COMMENT ON FUNCTION public.is_admin() IS
  'Returns true if current user has admin role in their tenant. Used in RLS policies for admin-only operations.';

GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

-- ============================================================
-- Enable RLS on all 5 core tables
-- ============================================================

ALTER TABLE profiles    ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenants     ENABLE ROW LEVEL SECURITY;
ALTER TABLE roles       ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_roles  ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_settings ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- profiles — users see own profile or same-tenant profiles
-- No INSERT policy: profiles are created by auto_create_profile trigger
-- No DELETE policy: soft delete via UPDATE
-- ============================================================

CREATE POLICY "profiles_select" ON profiles
  FOR SELECT TO authenticated
  USING (
    id = (SELECT auth.uid())
    OR (
      tenant_id = (SELECT public.get_my_tenant_id())
      AND deleted_at IS NULL
    )
  );

-- Users can only update their own profile
CREATE POLICY "profiles_update" ON profiles
  FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()))
  WITH CHECK (id = (SELECT auth.uid()));

-- ============================================================
-- tenants — users see own tenant, admins can update
-- No INSERT policy for now (tenant creation is a future feature)
-- No DELETE policy (soft delete via UPDATE)
-- ============================================================

CREATE POLICY "tenants_select" ON tenants
  FOR SELECT TO authenticated
  USING (
    id = (SELECT public.get_my_tenant_id())
    AND deleted_at IS NULL
  );

-- Admin-only update, scoped to own tenant
CREATE POLICY "tenants_update" ON tenants
  FOR UPDATE TO authenticated
  USING (
    id = (SELECT public.get_my_tenant_id())
    AND (SELECT public.is_admin())
  )
  WITH CHECK (
    id = (SELECT public.get_my_tenant_id())
    AND (SELECT public.is_admin())
  );

-- ============================================================
-- roles — same-tenant visibility, admin-only writes
-- No DELETE policy (soft delete via UPDATE)
-- ============================================================

CREATE POLICY "roles_select" ON roles
  FOR SELECT TO authenticated
  USING (
    tenant_id = (SELECT public.get_my_tenant_id())
    AND deleted_at IS NULL
  );

-- INSERT/UPDATE parity: both require admin + same tenant
CREATE POLICY "roles_insert" ON roles
  FOR INSERT TO authenticated
  WITH CHECK (
    tenant_id = (SELECT public.get_my_tenant_id())
    AND (SELECT public.is_admin())
  );

CREATE POLICY "roles_update" ON roles
  FOR UPDATE TO authenticated
  USING (
    tenant_id = (SELECT public.get_my_tenant_id())
    AND (SELECT public.is_admin())
  )
  WITH CHECK (
    tenant_id = (SELECT public.get_my_tenant_id())
    AND (SELECT public.is_admin())
  );

-- ============================================================
-- user_roles — same-tenant visibility, admin-only writes
-- DELETE allowed for admins (role unassignment)
-- ============================================================

CREATE POLICY "user_roles_select" ON user_roles
  FOR SELECT TO authenticated
  USING (
    tenant_id = (SELECT public.get_my_tenant_id())
    AND deleted_at IS NULL
  );

-- INSERT/UPDATE/DELETE parity: all require admin + same tenant
CREATE POLICY "user_roles_insert" ON user_roles
  FOR INSERT TO authenticated
  WITH CHECK (
    tenant_id = (SELECT public.get_my_tenant_id())
    AND (SELECT public.is_admin())
  );

CREATE POLICY "user_roles_update" ON user_roles
  FOR UPDATE TO authenticated
  USING (
    tenant_id = (SELECT public.get_my_tenant_id())
    AND (SELECT public.is_admin())
  )
  WITH CHECK (
    tenant_id = (SELECT public.get_my_tenant_id())
    AND (SELECT public.is_admin())
  );

CREATE POLICY "user_roles_delete" ON user_roles
  FOR DELETE TO authenticated
  USING (
    tenant_id = (SELECT public.get_my_tenant_id())
    AND (SELECT public.is_admin())
  );

-- ============================================================
-- app_settings — global readable, tenant-scoped readable,
-- admin-only writes for tenant settings
-- No DELETE policy (soft delete via UPDATE)
-- ============================================================

CREATE POLICY "app_settings_select" ON app_settings
  FOR SELECT TO authenticated
  USING (
    (tenant_id IS NULL AND deleted_at IS NULL)
    OR (
      tenant_id = (SELECT public.get_my_tenant_id())
      AND deleted_at IS NULL
    )
  );

-- INSERT/UPDATE parity: admin + own tenant
CREATE POLICY "app_settings_insert" ON app_settings
  FOR INSERT TO authenticated
  WITH CHECK (
    tenant_id = (SELECT public.get_my_tenant_id())
    AND (SELECT public.is_admin())
  );

CREATE POLICY "app_settings_update" ON app_settings
  FOR UPDATE TO authenticated
  USING (
    tenant_id = (SELECT public.get_my_tenant_id())
    AND (SELECT public.is_admin())
  )
  WITH CHECK (
    tenant_id = (SELECT public.get_my_tenant_id())
    AND (SELECT public.is_admin())
  );

-- ============================================================
-- Rollback
-- ============================================================
-- DROP POLICY IF EXISTS "profiles_select" ON profiles;
-- DROP POLICY IF EXISTS "profiles_update" ON profiles;
-- DROP POLICY IF EXISTS "tenants_select" ON tenants;
-- DROP POLICY IF EXISTS "tenants_update" ON tenants;
-- DROP POLICY IF EXISTS "roles_select" ON roles;
-- DROP POLICY IF EXISTS "roles_insert" ON roles;
-- DROP POLICY IF EXISTS "roles_update" ON roles;
-- DROP POLICY IF EXISTS "user_roles_select" ON user_roles;
-- DROP POLICY IF EXISTS "user_roles_insert" ON user_roles;
-- DROP POLICY IF EXISTS "user_roles_update" ON user_roles;
-- DROP POLICY IF EXISTS "user_roles_delete" ON user_roles;
-- DROP POLICY IF EXISTS "app_settings_select" ON app_settings;
-- DROP POLICY IF EXISTS "app_settings_insert" ON app_settings;
-- DROP POLICY IF EXISTS "app_settings_update" ON app_settings;
-- ALTER TABLE profiles DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE tenants DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE roles DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE user_roles DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE app_settings DISABLE ROW LEVEL SECURITY;
-- DROP FUNCTION IF EXISTS public.is_admin();
-- DROP FUNCTION IF EXISTS public.get_my_tenant_id();
