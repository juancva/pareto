-- ============================================================
-- Review Round 7 Fixes — Final pre-merge fixes
-- Risk: LOW (additive ALTER TABLE, function replacements)
-- ============================================================

-- ============================================================
-- FIX 45: FORCE ROW LEVEL SECURITY on all core tables
-- Table owner (postgres) bypasses RLS by default. FORCE ensures
-- even the owner role respects RLS policies.
-- [security-reviewer]
-- ============================================================
ALTER TABLE public.profiles      FORCE ROW LEVEL SECURITY;
ALTER TABLE public.organizations FORCE ROW LEVEL SECURITY;
ALTER TABLE public.roles         FORCE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles    FORCE ROW LEVEL SECURITY;
ALTER TABLE public.app_settings  FORCE ROW LEVEL SECURITY;

-- ============================================================
-- FIX 46: Cross-org defense-in-depth on SECURITY DEFINER RPCs
-- is_org_admin() already validates org membership via user_roles,
-- but an explicit profile.organization_id check prevents bypass
-- if is_org_admin logic ever changes.
-- [security-reviewer]
-- ============================================================

-- get_organization_members: add caller org membership check
CREATE OR REPLACE FUNCTION public.get_organization_members(
  p_org_id uuid,
  p_page   int  DEFAULT 1,
  p_search text DEFAULT ''
)
RETURNS json
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
DECLARE
  v_limit  int := 20;
  v_total  bigint;
  v_max_page int;
  v_safe_search text;
BEGIN
  -- Defense-in-depth: caller must belong to the target org
  IF (SELECT public.get_my_organization_id()) IS DISTINCT FROM p_org_id THEN
    RAISE EXCEPTION 'Not a member of this organization'
      USING ERRCODE = '42501';
  END IF;

  IF NOT public.is_org_admin(p_org_id) THEN
    RAISE EXCEPTION 'Org admin access required'
      USING ERRCODE = '42501';
  END IF;

  p_page := GREATEST(p_page, 1);
  v_safe_search := TRIM(p_search);
  v_safe_search := replace(replace(replace(v_safe_search, '\', '\\'), '%', '\%'), '_', '\_');

  SELECT count(*) INTO v_total
  FROM public.profiles pr
  WHERE pr.organization_id = p_org_id
    AND pr.deleted_at IS NULL
    AND pr.deactivated_at IS NULL
    AND (
      v_safe_search = '' OR (
        pr.first_name ILIKE '%' || v_safe_search || '%'
        OR pr.last_name ILIKE '%' || v_safe_search || '%'
        OR pr.email ILIKE '%' || v_safe_search || '%'
      )
    );

  v_max_page := GREATEST(CEIL(v_total::numeric / v_limit), 1)::int;
  p_page := LEAST(p_page, v_max_page);

  RETURN json_build_object(
    'members', COALESCE(
      (SELECT json_agg(m ORDER BY m.email) FROM (
        SELECT
          pr.id,
          pr.email,
          pr.first_name,
          pr.last_name,
          pr.avatar_url,
          pr.is_active,
          pr.created_at,
          COALESCE(
            (SELECT json_agg(r.slug ORDER BY r.slug)
             FROM public.user_roles ur
             JOIN public.roles r ON r.id = ur.role_id
             WHERE ur.user_id = pr.id
               AND ur.organization_id = p_org_id
               AND ur.deleted_at IS NULL
               AND r.deleted_at IS NULL),
            '[]'::json
          ) AS roles
        FROM public.profiles pr
        WHERE pr.organization_id = p_org_id
          AND pr.deleted_at IS NULL
          AND pr.deactivated_at IS NULL
          AND (
            v_safe_search = '' OR (
              pr.first_name ILIKE '%' || v_safe_search || '%'
              OR pr.last_name ILIKE '%' || v_safe_search || '%'
              OR pr.email ILIKE '%' || v_safe_search || '%'
            )
          )
        ORDER BY pr.email
        LIMIT v_limit OFFSET (p_page - 1) * v_limit
      ) m),
      '[]'::json
    ),
    'total',   v_total,
    'page',    p_page,
    'pages',   v_max_page
  );
END;
$$;

-- assign_role: add caller org membership check
CREATE OR REPLACE FUNCTION public.assign_role(
  p_user_id   uuid,
  p_role_slug text,
  p_org_id    uuid
)
RETURNS json
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
DECLARE
  v_role_id uuid;
  v_result  json;
BEGIN
  p_role_slug := lower(p_role_slug);

  -- Defense-in-depth: caller must belong to the target org
  IF (SELECT public.get_my_organization_id()) IS DISTINCT FROM p_org_id THEN
    RAISE EXCEPTION 'Not a member of this organization'
      USING ERRCODE = '42501';
  END IF;

  IF NOT public.is_org_admin(p_org_id) THEN
    RAISE EXCEPTION 'Organization admin access required'
      USING ERRCODE = '42501';
  END IF;

  -- Only owners can assign 'owner' role
  IF p_role_slug = 'owner' THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.user_roles ur
      JOIN public.roles r ON r.id = ur.role_id
      WHERE ur.user_id = (SELECT auth.uid())
        AND ur.organization_id = p_org_id
        AND r.slug = 'owner'
        AND ur.deleted_at IS NULL
        AND r.deleted_at IS NULL
    ) THEN
      RAISE EXCEPTION 'Only owners can assign the owner role'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  SELECT id INTO v_role_id
  FROM public.roles
  WHERE slug = p_role_slug
    AND deleted_at IS NULL;

  IF v_role_id IS NULL THEN
    RAISE EXCEPTION 'Role "%" not found', p_role_slug
      USING ERRCODE = 'P0002';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = p_user_id
      AND organization_id = p_org_id
      AND deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'User not found in organization'
      USING ERRCODE = 'P0002';
  END IF;

  -- Check for active duplicate (idempotent)
  SELECT json_build_object(
    'id',              ur.id,
    'user_id',         ur.user_id,
    'role_id',         ur.role_id,
    'organization_id', ur.organization_id,
    'created_at',      ur.created_at
  ) INTO v_result
  FROM public.user_roles ur
  WHERE ur.user_id = p_user_id
    AND ur.role_id = v_role_id
    AND ur.organization_id = p_org_id
    AND ur.deleted_at IS NULL;

  IF v_result IS NOT NULL THEN
    RETURN v_result;
  END IF;

  -- Reactivate soft-deleted assignment
  UPDATE public.user_roles
  SET
    deleted_at = NULL,
    deleted_by = NULL,
    updated_at = now(),
    updated_by = (SELECT auth.uid())
  WHERE user_id = p_user_id
    AND role_id = v_role_id
    AND organization_id = p_org_id
    AND deleted_at IS NOT NULL
  RETURNING json_build_object(
    'id',              id,
    'user_id',         user_id,
    'role_id',         role_id,
    'organization_id', organization_id,
    'created_at',      created_at
  ) INTO v_result;

  IF v_result IS NULL THEN
    BEGIN
      INSERT INTO public.user_roles (user_id, role_id, organization_id, created_by, updated_by)
      VALUES (p_user_id, v_role_id, p_org_id, (SELECT auth.uid()), (SELECT auth.uid()))
      RETURNING json_build_object(
        'id',              id,
        'user_id',         user_id,
        'role_id',         role_id,
        'organization_id', organization_id,
        'created_at',      created_at
      ) INTO v_result;
    EXCEPTION WHEN unique_violation THEN
      SELECT json_build_object(
        'id',              ur.id,
        'user_id',         ur.user_id,
        'role_id',         ur.role_id,
        'organization_id', ur.organization_id,
        'created_at',      ur.created_at
      ) INTO v_result
      FROM public.user_roles ur
      WHERE ur.user_id = p_user_id
        AND ur.role_id = v_role_id
        AND ur.organization_id = p_org_id
        AND ur.deleted_at IS NULL;
    END;
  END IF;

  RETURN v_result;
END;
$$;

-- revoke_role: add caller org membership check + self-revocation guard
CREATE OR REPLACE FUNCTION public.revoke_role(
  p_user_id   uuid,
  p_role_slug text,
  p_org_id    uuid
)
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
DECLARE
  v_role_id  uuid;
  v_affected int;
BEGIN
  p_role_slug := lower(TRIM(p_role_slug));

  -- Defense-in-depth: caller must belong to the target org
  IF (SELECT public.get_my_organization_id()) IS DISTINCT FROM p_org_id THEN
    RAISE EXCEPTION 'Not a member of this organization'
      USING ERRCODE = '42501';
  END IF;

  IF NOT public.is_org_admin(p_org_id) THEN
    RAISE EXCEPTION 'Org admin access required'
      USING ERRCODE = '42501';
  END IF;

  -- Prevent self-revocation of admin/owner (could lock out of admin panel)
  IF p_user_id = (SELECT auth.uid()) AND p_role_slug IN ('admin', 'owner') THEN
    RAISE EXCEPTION 'Cannot revoke your own admin or owner role'
      USING ERRCODE = '42501';
  END IF;

  -- Owner-only check for owner role operations
  IF p_role_slug = 'owner' THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.user_roles ur
      JOIN public.roles r ON r.id = ur.role_id
      WHERE ur.user_id = (SELECT auth.uid())
        AND ur.organization_id = p_org_id
        AND r.slug = 'owner'
        AND ur.deleted_at IS NULL
        AND r.deleted_at IS NULL
    ) THEN
      RAISE EXCEPTION 'Only owners can revoke the owner role'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  -- Prevent revoking the last owner (with FOR UPDATE to prevent TOCTOU race)
  IF p_role_slug = 'owner' THEN
    IF (
      SELECT count(*)
      FROM public.user_roles ur
      JOIN public.roles r ON r.id = ur.role_id
      WHERE ur.organization_id = p_org_id
        AND r.slug = 'owner'
        AND ur.deleted_at IS NULL
        AND r.deleted_at IS NULL
      FOR UPDATE OF ur
    ) <= 1 THEN
      RAISE EXCEPTION 'Cannot revoke the last owner role in an organization'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  SELECT id INTO v_role_id
  FROM public.roles
  WHERE slug = p_role_slug
    AND deleted_at IS NULL;

  IF v_role_id IS NULL THEN
    RAISE EXCEPTION 'Role "%" not found', p_role_slug
      USING ERRCODE = 'P0002';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = p_user_id
      AND organization_id = p_org_id
      AND deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'User not found in organization'
      USING ERRCODE = 'P0002';
  END IF;

  UPDATE public.user_roles
  SET
    deleted_at = now(),
    deleted_by = (SELECT auth.uid()),
    updated_at = now(),
    updated_by = (SELECT auth.uid())
  WHERE user_id = p_user_id
    AND role_id = v_role_id
    AND organization_id = p_org_id
    AND deleted_at IS NULL;

  GET DIAGNOSTICS v_affected = ROW_COUNT;

  IF v_affected = 0 THEN
    RAISE EXCEPTION 'Role assignment not found for user'
      USING ERRCODE = 'P0002';
  END IF;
END;
$$;
