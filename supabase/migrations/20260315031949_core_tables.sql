-- ============================================================
-- Phase 1A-1: Core Tables
-- Creates the foundational schema: organizations, profiles,
-- roles, user_roles, and app_settings.
-- Risk: SAFE (additive — new tables only)
-- RLS: enabled in separate migration (1A-3)
-- Triggers: created in separate migration (1A-2)
-- ============================================================

-- ============================================================
-- 1. organizations — top-level organizational unit
-- ============================================================
CREATE TABLE organizations (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  name       text        NOT NULL,
  slug       text        UNIQUE NOT NULL,
  timezone   text,

  -- audit fields
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
  deleted_at timestamptz,
  deleted_by uuid        REFERENCES auth.users(id) ON DELETE SET NULL
);

COMMENT ON TABLE organizations IS 'Top-level organizational unit for multi-tenancy';

-- ============================================================
-- 2. profiles — extends auth.users with app-specific data
-- ============================================================
CREATE TABLE profiles (
  id                      uuid        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id         uuid        REFERENCES organizations(id) ON DELETE SET NULL,
  email                   text        NOT NULL,
  first_name              text,
  last_name               text,
  avatar_url              text,
  timezone                text,
  role                    text        NOT NULL DEFAULT 'standard' CHECK (role IN ('admin', 'standard')),
  is_active               boolean     NOT NULL DEFAULT true,
  onboarding_completed_at timestamptz,
  deactivated_at          timestamptz,
  deactivated_by          uuid        REFERENCES auth.users(id) ON DELETE SET NULL,

  -- audit fields
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
  deleted_at timestamptz,
  deleted_by uuid        REFERENCES auth.users(id) ON DELETE SET NULL
);

COMMENT ON TABLE profiles IS 'Extends auth.users with app-specific profile data';

CREATE UNIQUE INDEX idx_profiles_email ON profiles(email);
CREATE INDEX idx_profiles_organization_id ON profiles(organization_id);
CREATE INDEX idx_profiles_first_name ON profiles(first_name);
CREATE INDEX idx_profiles_last_name ON profiles(last_name);

-- ============================================================
-- 3. roles — global role definitions
-- ============================================================
CREATE TABLE roles (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug        text UNIQUE NOT NULL,
  name        text NOT NULL,
  description text,

  -- audit fields
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
  deleted_at timestamptz,
  deleted_by uuid        REFERENCES auth.users(id) ON DELETE SET NULL
);

COMMENT ON TABLE roles IS 'Global role definitions used for org-level role assignments';

-- ============================================================
-- 4. user_roles — assigns roles to users within an organization
-- ============================================================
CREATE TABLE user_roles (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  role_id         uuid NOT NULL REFERENCES roles(id)    ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,

  -- audit fields
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
  deleted_at timestamptz,
  deleted_by uuid        REFERENCES auth.users(id) ON DELETE SET NULL,

  UNIQUE(user_id, role_id)
);

COMMENT ON TABLE user_roles IS 'Junction table assigning roles to users within an organization';

CREATE INDEX idx_user_roles_organization_user ON user_roles(organization_id, user_id);

-- ============================================================
-- 5. app_settings — global key-value configuration
-- ============================================================
CREATE TABLE app_settings (
  id          uuid    PRIMARY KEY DEFAULT gen_random_uuid(),
  key         text    NOT NULL UNIQUE,
  value       jsonb   NOT NULL,
  description text,
  value_type  text    NOT NULL DEFAULT 'string' CHECK (value_type IN ('string', 'integer', 'boolean', 'json')),
  is_public   boolean NOT NULL DEFAULT false,

  -- audit fields
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
  deleted_at timestamptz,
  deleted_by uuid        REFERENCES auth.users(id) ON DELETE SET NULL
);

COMMENT ON TABLE app_settings IS 'Global key-value configuration store';

-- ============================================================
-- Rollback
-- ============================================================
-- DROP TABLE IF EXISTS app_settings;
-- DROP TABLE IF EXISTS user_roles;
-- DROP TABLE IF EXISTS roles;
-- DROP TABLE IF EXISTS profiles;
-- DROP TABLE IF EXISTS organizations;
