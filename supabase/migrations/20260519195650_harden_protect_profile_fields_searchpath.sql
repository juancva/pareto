-- Harden protect_profile_fields search_path to '' + FQN refs (PKO-279).
--
-- Defense-in-depth per agent-os/standards/supabase/security-definer-trigger-bypass.
-- Before: SET search_path = 'pg_temp', 'pg_catalog', 'public' (pg_temp shadowing surface).
-- After:  SET search_path = '' + fully qualified pg_catalog.* refs (no shadowing possible).
--
-- CREATE OR REPLACE FUNCTION preserves trigger attachment (public.profiles BEFORE UPDATE)
-- and existing GRANTs (anon, authenticated, service_role). Per Postgres docs, we do NOT
-- need to re-create the trigger or re-issue GRANTs.
--
-- Body logic is byte-equivalent to the baseline: same v_allowed parsing, same per-column
-- gate, same RETURN NEW path so the BEFORE UPDATE trigger keeps firing realtime broadcasts
-- on public.profiles (consumed by packages/hooks/src/use-profile.ts).
--
-- Bypass GUC contract unchanged: callers set app.bypass_columns (comma-separated list)
-- for the narrow scope they need; service_role retains unconditional bypass.

CREATE OR REPLACE FUNCTION public.protect_profile_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_allowed text[] := COALESCE(
    pg_catalog.string_to_array(
      NULLIF(pg_catalog.current_setting('app.bypass_columns', true), ''),
      ','
    ),
    '{}'::text[]
  );
BEGIN
  -- service_role retains unconditional bypass (direct DB access, seed scripts).
  IF pg_catalog.current_setting('role', true) = 'service_role' THEN
    RETURN NEW;
  END IF;

  -- Per-column gate. Each protected field only raises if changed AND not
  -- declared in app.bypass_columns by the calling RPC. This eliminates the
  -- "one toggle opens everything" class of bug.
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

  IF NEW.org_role IS DISTINCT FROM OLD.org_role
     AND NOT ('org_role' = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Cannot change org_role'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.organization_id IS DISTINCT FROM OLD.organization_id
     AND NOT ('organization_id' = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Cannot change organization_id'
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
$$;

-- Trigger-only function hardening (S2 security-reviewer follow-up).
-- The function is invoked indirectly via the BEFORE UPDATE trigger on
-- public.profiles; no client ever calls it directly. Per
-- agent-os/standards/supabase/security-definer-trigger-bypass.md, revoke
-- direct EXECUTE from anon/authenticated/PUBLIC and keep only service_role
-- (the row owner that runs the trigger). CREATE OR REPLACE preserved the
-- baseline GRANT ALL; this REVOKE narrows the surface explicitly.
REVOKE ALL ON FUNCTION public.protect_profile_fields() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.protect_profile_fields() FROM anon;
REVOKE ALL ON FUNCTION public.protect_profile_fields() FROM authenticated;
GRANT EXECUTE ON FUNCTION public.protect_profile_fields() TO service_role;
