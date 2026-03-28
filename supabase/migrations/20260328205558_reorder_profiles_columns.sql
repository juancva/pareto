-- ============================================================
-- Reorder profiles columns using semantic grouping
-- PostgreSQL cannot reorder columns; DROP + CREATE is required.
-- No production data exists. Will be squashed before main merge.
-- Risk: HIGH (drops and recreates profiles with all dependents)
-- Depends on: all prior migrations (this is the final column ordering pass)
-- ============================================================

BEGIN;

-- ============================================================
-- 1. CREATE NEW TABLE with correct column order
-- ============================================================

CREATE TABLE public.profiles_new (
  -- PK
  id                      uuid        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  -- Identity
  email                   text        NOT NULL,
  first_name              text,
  last_name               text,
  app_role                text        NOT NULL DEFAULT 'standard' CHECK (app_role IN ('admin', 'standard')),
  -- Tenancy
  organization_id         uuid        REFERENCES organizations(id) ON DELETE SET NULL,
  org_role                text        NOT NULL DEFAULT 'member' CHECK (org_role IN ('owner', 'admin', 'member')),
  -- Status
  is_active               boolean     NOT NULL DEFAULT true,
  -- Optional
  avatar_url              text,
  timezone                text,
  -- Lifecycle
  onboarding_completed_at timestamptz,
  deactivated_at          timestamptz,
  deactivated_by          uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
  -- Audit
  created_at              timestamptz NOT NULL DEFAULT now(),
  created_by              uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at              timestamptz NOT NULL DEFAULT now(),
  updated_by              uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
  deleted_at              timestamptz,
  deleted_by              uuid        REFERENCES auth.users(id) ON DELETE SET NULL
);

-- ============================================================
-- 2. COPY DATA (explicit column mapping)
-- ============================================================

INSERT INTO public.profiles_new (
  id, email, first_name, last_name, app_role,
  organization_id, org_role,
  is_active,
  avatar_url, timezone,
  onboarding_completed_at, deactivated_at, deactivated_by,
  created_at, created_by, updated_at, updated_by, deleted_at, deleted_by
)
SELECT
  id, email, first_name, last_name, app_role,
  organization_id, org_role,
  is_active,
  avatar_url, timezone,
  onboarding_completed_at, deactivated_at, deactivated_by,
  created_at, created_by, updated_at, updated_by, deleted_at, deleted_by
FROM public.profiles;

-- ============================================================
-- 3. DROP OLD TABLE (CASCADE removes: RLS policies, triggers, indexes)
--    Functions that query profiles are NOT dropped (they reference by name).
-- ============================================================

DROP TABLE public.profiles CASCADE;

-- ============================================================
-- 4. RENAME NEW TABLE
-- ============================================================

ALTER TABLE public.profiles_new RENAME TO profiles;

-- ============================================================
-- 5. RECREATE INDEXES
-- ============================================================

CREATE UNIQUE INDEX idx_profiles_email ON public.profiles(email);
CREATE INDEX idx_profiles_organization_id ON public.profiles(organization_id);
CREATE INDEX idx_profiles_org_role ON public.profiles(organization_id, org_role);

-- ============================================================
-- 6. RECREATE RLS
-- ============================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles FORCE ROW LEVEL SECURITY;

CREATE POLICY "profiles_select" ON public.profiles
  FOR SELECT TO authenticated
  USING (
    (id = (SELECT auth.uid()) AND deleted_at IS NULL)
    OR (
      organization_id IS NOT NULL
      AND organization_id = (SELECT public.get_my_organization_id())
      AND deleted_at IS NULL
    )
  );

CREATE POLICY "profiles_update" ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()) AND deleted_at IS NULL)
  WITH CHECK (id = (SELECT auth.uid()) AND deleted_at IS NULL);

-- ============================================================
-- 7. RECREATE TRIGGERS (functions still exist, only trigger objects were dropped)
-- ============================================================

CREATE TRIGGER set_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER set_audit_user
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION set_audit_user();

CREATE TRIGGER protect_profile_fields
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_fields();

-- ============================================================
-- 8. RECREATE TABLE COMMENT
-- ============================================================

COMMENT ON TABLE public.profiles IS 'Extends auth.users with app-specific profile data';

COMMIT;
