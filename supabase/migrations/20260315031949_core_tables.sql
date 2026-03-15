-- ============================================================
-- Phase 1A-1: Core Tables
-- Creates the foundational multi-tenant schema: tenants,
-- profiles, roles, user_roles, and app_settings.
-- Risk: SAFE (additive — new tables only)
-- RLS: enabled in separate migration (1A-3)
-- Triggers: created in separate migration (1A-2)
-- ============================================================

-- ============================================================
-- 1. tenants — top-level organizational unit for multi-tenancy
-- ============================================================
CREATE TABLE tenants (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  name       text        NOT NULL,
  slug       text        UNIQUE NOT NULL,
  settings   jsonb       DEFAULT '{}',

  -- audit fields
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
  deleted_at timestamptz,
  deleted_by uuid        REFERENCES auth.users(id) ON DELETE SET NULL
);

COMMENT ON TABLE tenants IS 'Top-level organizational unit for multi-tenancy';

-- ============================================================
-- 2. profiles — extends auth.users with app-specific data
-- ============================================================
CREATE TABLE profiles (
  id                      uuid        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  tenant_id               uuid        REFERENCES tenants(id) ON DELETE SET NULL,
  display_name            text,
  avatar_url              text,
  is_active               boolean     NOT NULL DEFAULT true,
  onboarding_completed_at timestamptz,

  -- audit fields
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
  deleted_at timestamptz,
  deleted_by uuid        REFERENCES auth.users(id) ON DELETE SET NULL
);

COMMENT ON TABLE profiles IS 'Extends auth.users with app-specific profile data';

CREATE INDEX idx_profiles_tenant_id ON profiles(tenant_id);

-- ============================================================
-- 3. roles — predefined roles scoped to a tenant
-- ============================================================
CREATE TABLE roles (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name        text NOT NULL CHECK (name IN ('admin', 'member', 'viewer')),
  description text,

  -- audit fields
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
  deleted_at timestamptz,
  deleted_by uuid        REFERENCES auth.users(id) ON DELETE SET NULL,

  UNIQUE(tenant_id, name)
);

COMMENT ON TABLE roles IS 'Predefined role definitions scoped to a tenant';

-- FK index on tenant_id covered by UNIQUE(tenant_id, name)

-- ============================================================
-- 4. user_roles — assigns roles to users within a tenant
-- ============================================================
CREATE TABLE user_roles (
  id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id   uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  role_id   uuid NOT NULL REFERENCES roles(id)    ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES tenants(id)   ON DELETE CASCADE,

  -- audit fields
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
  deleted_at timestamptz,
  deleted_by uuid        REFERENCES auth.users(id) ON DELETE SET NULL,

  UNIQUE(user_id, role_id)
);

COMMENT ON TABLE user_roles IS 'Junction table assigning roles to users within a tenant';

CREATE INDEX idx_user_roles_tenant_user ON user_roles(tenant_id, user_id);

-- ============================================================
-- 5. app_settings — key-value config, global or per-tenant
-- ============================================================
CREATE TABLE app_settings (
  id          uuid  PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   uuid  REFERENCES tenants(id) ON DELETE CASCADE,
  key         text  NOT NULL,
  value       jsonb NOT NULL,
  description text,

  -- audit fields
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
  deleted_at timestamptz,
  deleted_by uuid        REFERENCES auth.users(id) ON DELETE SET NULL,

  UNIQUE(tenant_id, key)
);

COMMENT ON TABLE app_settings IS 'Key-value configuration store, global (tenant_id IS NULL) or per-tenant';

-- Ensure only one row per key when tenant_id is NULL (global settings)
CREATE UNIQUE INDEX idx_app_settings_global_key ON app_settings(key) WHERE tenant_id IS NULL;

-- ============================================================
-- Rollback
-- ============================================================
-- DROP TABLE IF EXISTS app_settings;
-- DROP TABLE IF EXISTS user_roles;
-- DROP TABLE IF EXISTS roles;
-- DROP TABLE IF EXISTS profiles;
-- DROP TABLE IF EXISTS tenants;
