-- ============================================================
-- Phase 1A-2: Audit Trigger Functions
-- Creates reusable trigger functions for auto-populating audit
-- fields and applies them to all core tables.
-- Risk: SAFE (additive — new functions and triggers only)
-- Depends on: 20260315031949_core_tables.sql
-- ============================================================

-- ============================================================
-- 1. set_updated_at() — auto-update updated_at on every UPDATE
-- ============================================================
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = pg_temp, pg_catalog, public;

COMMENT ON FUNCTION set_updated_at() IS 'Set updated_at to now() on every row update';

-- ============================================================
-- 2. set_audit_user() — auto-populate created_by/updated_by
--    COALESCE allows SECURITY DEFINER functions to set
--    these explicitly (e.g., auto_create_profile).
-- ============================================================
CREATE OR REPLACE FUNCTION set_audit_user()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.created_by = COALESCE(NEW.created_by, (SELECT auth.uid()));
    NEW.updated_by = COALESCE(NEW.updated_by, (SELECT auth.uid()));
  ELSIF TG_OP = 'UPDATE' THEN
    NEW.updated_by = COALESCE((SELECT auth.uid()), NEW.updated_by);
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = pg_temp, pg_catalog, public;

COMMENT ON FUNCTION set_audit_user() IS 'Auto-populate created_by/updated_by from auth.uid(), with COALESCE for explicit overrides';

-- ============================================================
-- 3. auto_create_profile() — create profile row on signup
--    SECURITY DEFINER: must bypass RLS to insert into profiles.
--    Explicitly sets created_by/updated_by because auth.uid()
--    may not be available during the signup flow.
-- ============================================================
CREATE OR REPLACE FUNCTION auto_create_profile()
RETURNS TRIGGER AS $$
DECLARE
  v_member_role_id uuid;
BEGIN
  INSERT INTO public.profiles (id, email, first_name, role, created_by, updated_by)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'first_name', NULL),
    'standard',
    NEW.id,
    NEW.id
  );

  -- Auto-assign default 'member' role in user_roles (app-level, no org yet)
  SELECT id INTO v_member_role_id FROM public.roles WHERE slug = 'member' AND deleted_at IS NULL;

  IF v_member_role_id IS NOT NULL THEN
    INSERT INTO public.user_roles (user_id, role_id, created_by, updated_by)
    VALUES (NEW.id, v_member_role_id, NEW.id, NEW.id);
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_temp, pg_catalog, public;

COMMENT ON FUNCTION auto_create_profile() IS 'Auto-create a profiles row when a new auth.users row is inserted';

-- ============================================================
-- 4. Apply triggers to all core tables
-- ============================================================

-- organizations
CREATE TRIGGER set_updated_at BEFORE UPDATE ON organizations
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER set_audit_user BEFORE INSERT OR UPDATE ON organizations
  FOR EACH ROW EXECUTE FUNCTION set_audit_user();

-- profiles
CREATE TRIGGER set_updated_at BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER set_audit_user BEFORE INSERT OR UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION set_audit_user();

-- roles
CREATE TRIGGER set_updated_at BEFORE UPDATE ON roles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER set_audit_user BEFORE INSERT OR UPDATE ON roles
  FOR EACH ROW EXECUTE FUNCTION set_audit_user();

-- user_roles
CREATE TRIGGER set_updated_at BEFORE UPDATE ON user_roles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER set_audit_user BEFORE INSERT OR UPDATE ON user_roles
  FOR EACH ROW EXECUTE FUNCTION set_audit_user();

-- app_settings
CREATE TRIGGER set_updated_at BEFORE UPDATE ON app_settings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER set_audit_user BEFORE INSERT OR UPDATE ON app_settings
  FOR EACH ROW EXECUTE FUNCTION set_audit_user();

-- ============================================================
-- 5. Auto-create profile on auth.users insert
-- ============================================================
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION auto_create_profile();

-- ============================================================
-- Rollback
-- ============================================================
-- DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
-- DROP TRIGGER IF EXISTS set_audit_user ON app_settings;
-- DROP TRIGGER IF EXISTS set_updated_at ON app_settings;
-- DROP TRIGGER IF EXISTS set_audit_user ON user_roles;
-- DROP TRIGGER IF EXISTS set_updated_at ON user_roles;
-- DROP TRIGGER IF EXISTS set_audit_user ON roles;
-- DROP TRIGGER IF EXISTS set_updated_at ON roles;
-- DROP TRIGGER IF EXISTS set_audit_user ON profiles;
-- DROP TRIGGER IF EXISTS set_updated_at ON profiles;
-- DROP TRIGGER IF EXISTS set_audit_user ON organizations;
-- DROP TRIGGER IF EXISTS set_updated_at ON organizations;
-- DROP FUNCTION IF EXISTS auto_create_profile();
-- DROP FUNCTION IF EXISTS set_audit_user();
-- DROP FUNCTION IF EXISTS set_updated_at();
