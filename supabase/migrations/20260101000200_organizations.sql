CREATE FUNCTION private.org_roles_managed_by(p_org_role text)
RETURNS text[]
LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$
  SELECT CASE p_org_role
    WHEN 'owner' THEN ARRAY['owner', 'admin', 'member']
    WHEN 'admin' THEN ARRAY['admin', 'member']
    ELSE '{}'
  END
$$;
GRANT EXECUTE ON FUNCTION private.org_roles_managed_by(text) TO service_role;

CREATE TABLE public.organizations (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  public_id  text        NOT NULL DEFAULT private.new_public_id('org')
                         CONSTRAINT organizations_public_id_format CHECK (public_id ~ '^org_[123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz]{16}$'),
  name       text        NOT NULL CHECK (length(name) BETWEEN 2 AND 100),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid        REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid        REFERENCES public.profiles(id) ON DELETE SET NULL,
  deleted_at timestamptz,
  deleted_by uuid        REFERENCES public.profiles(id) ON DELETE SET NULL
);

CREATE UNIQUE INDEX organizations_public_id_key ON public.organizations (public_id);

CREATE TABLE public.organization_members (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid        NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id         uuid        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  org_role        text        NOT NULL CHECK (org_role = ANY (private.org_roles_managed_by('owner'))),
  created_at      timestamptz NOT NULL DEFAULT now(),
  deleted_at      timestamptz,
  deleted_by      uuid        REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT organization_members_deleted_by_needs_deleted_at CHECK (deleted_by IS NULL OR deleted_at IS NOT NULL)
);

CREATE UNIQUE INDEX organization_members_one_current ON public.organization_members (organization_id, user_id) WHERE deleted_at IS NULL;
CREATE INDEX organization_members_user_id ON public.organization_members (user_id);

CREATE FUNCTION public.my_memberships()
RETURNS TABLE(organization_id uuid, org_role text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT m.organization_id, m.org_role
  FROM public.organization_members m
  JOIN public.organizations o ON o.id = m.organization_id AND o.deleted_at IS NULL
  JOIN public.profiles p ON p.id = m.user_id AND p.is_active
  WHERE m.user_id = (SELECT public.get_my_actor_id())
    AND m.deleted_at IS NULL
$$;
GRANT EXECUTE ON FUNCTION public.my_memberships() TO authenticated;

CREATE FUNCTION private.is_org_admin(p_org_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.my_memberships()
    WHERE organization_id = p_org_id AND private.org_roles_managed_by(org_role) <> '{}'
  )
$$;

CREATE FUNCTION private.has_other_active_owner(p_org_id uuid, p_user_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organization_members m
    JOIN public.profiles p ON p.id = m.user_id
    WHERE m.organization_id = p_org_id
      AND m.user_id <> p_user_id
      AND m.org_role = 'owner'
      AND m.deleted_at IS NULL
      AND p.is_active
      AND p.deleted_at IS NULL
      AND private.usable_supabase_subject(p.id) IS NOT NULL
  )
$$;

CREATE FUNCTION private.lock_organizations_of(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  PERFORM 1
  FROM public.organizations
  WHERE id IN (
    SELECT organization_id
    FROM public.organization_members
    WHERE user_id = p_user_id AND deleted_at IS NULL
  )
  ORDER BY id
  FOR NO KEY UPDATE;
END;
$$;

CREATE FUNCTION private.lock_organization_as_member(p_org_id uuid)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_org_role text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.my_memberships() WHERE organization_id = p_org_id) THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
  END IF;

  PERFORM 1 FROM public.organizations WHERE id = p_org_id FOR NO KEY UPDATE;

  SELECT org_role INTO v_org_role FROM public.my_memberships() WHERE organization_id = p_org_id;
  IF v_org_role IS NULL THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
  END IF;

  RETURN v_org_role;
END;
$$;

CREATE FUNCTION private.lock_organization_as_manager(p_org_id uuid)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_org_role text := private.lock_organization_as_member(p_org_id);
BEGIN
  IF private.org_roles_managed_by(v_org_role) = '{}' THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
  END IF;
  RETURN v_org_role;
END;
$$;

CREATE TRIGGER enforce_public_id BEFORE UPDATE ON public.organizations
  FOR EACH ROW WHEN (NEW.public_id IS DISTINCT FROM OLD.public_id) EXECUTE FUNCTION private.enforce_public_id();
CREATE TRIGGER set_audit_user BEFORE INSERT OR UPDATE ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION private.set_audit_user();
CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.organizations TO service_role;

ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.organization_members TO service_role;

CREATE FUNCTION private.keep_organization_owner()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_goes_for_good boolean := TG_OP = 'DELETE' OR NEW.deleted_at IS NOT NULL;
BEGIN
  PERFORM private.lock_organizations_of(OLD.id);

  IF EXISTS (
    SELECT 1
    FROM public.organization_members mine
    CROSS JOIN LATERAL (
      SELECT count(*) AS members,
             count(*) FILTER (WHERE p.is_active) AS active_members
      FROM public.organization_members m
      JOIN public.profiles p ON p.id = m.user_id AND p.deleted_at IS NULL
      WHERE m.organization_id = mine.organization_id
        AND m.user_id <> OLD.id
        AND m.deleted_at IS NULL
    ) others
    WHERE mine.user_id = OLD.id
      AND mine.org_role = 'owner'
      AND mine.deleted_at IS NULL
      AND NOT private.has_other_active_owner(mine.organization_id, OLD.id)
      AND (
        (OLD.is_active AND others.active_members > 0)
        OR (v_goes_for_good AND others.members > 0)
      )
  ) THEN
    RAISE EXCEPTION 'The organization still has members and this is its only owner'
      USING ERRCODE = 'ORG01';
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE TRIGGER keep_organization_owner_on_deactivate BEFORE UPDATE OF deactivated_at, deleted_at ON public.profiles
  FOR EACH ROW WHEN (
    OLD.deleted_at IS NULL
    AND (NEW.deleted_at IS NOT NULL OR (OLD.deactivated_at IS NULL AND NEW.deactivated_at IS NOT NULL))
  ) EXECUTE FUNCTION private.keep_organization_owner();
CREATE TRIGGER keep_organization_owner_on_delete BEFORE DELETE ON public.profiles
  FOR EACH ROW WHEN (OLD.deleted_at IS NULL) EXECUTE FUNCTION private.keep_organization_owner();

CREATE FUNCTION private.need_active_owner_to_return()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  PERFORM private.lock_organizations_of(OLD.id);

  IF EXISTS (
    SELECT 1
    FROM public.organization_members m
    WHERE m.user_id = OLD.id
      AND m.org_role <> 'owner'
      AND m.deleted_at IS NULL
      AND NOT private.has_other_active_owner(m.organization_id, OLD.id)
  ) THEN
    RAISE EXCEPTION 'The organization has no active owner: reactivate its owner first'
      USING ERRCODE = 'ORG01';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER need_active_owner_to_return BEFORE UPDATE OF deactivated_at ON public.profiles
  FOR EACH ROW WHEN (OLD.deactivated_at IS NOT NULL AND NEW.deactivated_at IS NULL AND NEW.deleted_at IS NULL)
  EXECUTE FUNCTION private.need_active_owner_to_return();

CREATE FUNCTION public.open_my_organization(p_last_visited text DEFAULT NULL)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_uid    uuid := private.require_active_user();
  v_org_id uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.organization_members WHERE user_id = v_uid) THEN
    PERFORM 1 FROM public.profiles WHERE id = v_uid FOR UPDATE;
    PERFORM private.require_active_user();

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

      INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, after_data)
      VALUES (v_uid, 'organization.created', 'organization', v_org_id::text, jsonb_build_object('org_role', 'owner'));
    END IF;
  END IF;

  RETURN (
    SELECT o.public_id
    FROM public.my_memberships() mine
    JOIN public.organizations o ON o.id = mine.organization_id
    ORDER BY o.public_id IS NOT DISTINCT FROM p_last_visited DESC, o.created_at, o.id
    LIMIT 1
  );
END;
$$;
GRANT EXECUTE ON FUNCTION public.open_my_organization(text) TO authenticated;

CREATE FUNCTION public.get_my_organizations()
RETURNS json
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT COALESCE(
    json_agg(
      json_build_object('id', o.id, 'public_id', o.public_id, 'name', o.name, 'updated_at', o.updated_at, 'org_role', mine.org_role)
      ORDER BY lower(o.name), o.id
    ),
    '[]'::json
  )
  FROM public.my_memberships() mine
  JOIN public.organizations o ON o.id = mine.organization_id;
$$;
GRANT EXECUTE ON FUNCTION public.get_my_organizations() TO authenticated;

CREATE FUNCTION public.find_my_organization(p_public_id text)
RETURNS json
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT json_build_object('id', o.id)
  FROM public.organizations o
  WHERE o.public_id = p_public_id
    AND o.id IN (SELECT mine.organization_id FROM public.my_memberships() mine);
$$;
GRANT EXECUTE ON FUNCTION public.find_my_organization(text) TO authenticated;

CREATE FUNCTION public.update_organization_name(p_org_id uuid, p_name text, p_expected_updated_at timestamptz)
RETURNS json
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_caller_id  uuid := (SELECT public.get_my_actor_id());
  v_old_name   text;
  v_updated_at timestamptz;
BEGIN
  PERFORM private.lock_organization_as_manager(p_org_id);

  p_name := TRIM(p_name);

  SELECT name, updated_at INTO v_old_name, v_updated_at
  FROM public.organizations
  WHERE id = p_org_id;

  IF v_updated_at IS DISTINCT FROM p_expected_updated_at THEN
    RAISE EXCEPTION 'concurrent_modification' USING ERRCODE = '40001';
  END IF;

  IF v_old_name IS DISTINCT FROM p_name THEN
    UPDATE public.organizations
    SET name = p_name,
        updated_by = v_caller_id
    WHERE id = p_org_id
    RETURNING updated_at INTO v_updated_at;

    INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, after_data)
    VALUES (
      v_caller_id,
      'organization.renamed',
      'organization',
      p_org_id::text,
      jsonb_build_object('changed_fields', ARRAY['name'])
    );
  END IF;

  RETURN json_build_object('id', p_org_id, 'name', p_name, 'updated_at', v_updated_at);
EXCEPTION WHEN check_violation OR not_null_violation THEN
  RAISE EXCEPTION 'Invalid name' USING ERRCODE = '22023';
END;
$$;
GRANT EXECUTE ON FUNCTION public.update_organization_name(uuid, text, timestamptz) TO authenticated;

CREATE FUNCTION private.offset_page(p_total bigint, p_page integer, p_page_size integer)
RETURNS TABLE(page_size integer, row_offset bigint, reply jsonb)
LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$
  SELECT size, (page - 1)::bigint * size,
    jsonb_build_object('total', p_total, 'page', page, 'page_size', size, 'total_pages', pages)
  FROM (SELECT GREATEST(LEAST(p_page_size, 100), 1) AS size) AS sized,
    LATERAL (SELECT GREATEST(CEIL(p_total::numeric / size), 1)::int AS pages) AS counted,
    LATERAL (SELECT LEAST(GREATEST(p_page, 1), pages) AS page) AS clamped
$$;

CREATE FUNCTION public.get_organization_members(
  p_org_id uuid,
  p_page integer DEFAULT 1,
  p_page_size integer DEFAULT 20,
  p_search text DEFAULT ''
)
RETURNS json
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_pattern  text := private.search_pattern(p_search);
  v_manages  boolean := private.is_org_admin(p_org_id);
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.my_memberships() WHERE organization_id = p_org_id) THEN
    RAISE EXCEPTION 'Access denied'
      USING ERRCODE = '42501';
  END IF;

  RETURN (WITH matching AS (
    SELECT pr.id, m.org_role
    FROM public.organization_members m
    JOIN public.profiles pr ON pr.id = m.user_id
    WHERE m.organization_id = p_org_id
      AND m.deleted_at IS NULL
      AND pr.deleted_at IS NULL
      AND (pr.is_active OR v_manages)
      AND (
        v_pattern IS NULL
        OR private.person_search_text(pr.first_name, pr.last_name, pr.email) ILIKE v_pattern
      )
  ),
  offset_page AS (
    SELECT * FROM private.offset_page((SELECT count(*) FROM matching), p_page, p_page_size)
  ),
  page_rows AS (
    SELECT
      pr.id,
      pr.email,
      pr.first_name,
      pr.last_name,
      pr.avatar_url,
      pr.is_active,
      matching.org_role
    FROM matching
    JOIN public.profiles pr ON pr.id = matching.id
    ORDER BY pr.email
    LIMIT (SELECT page_size FROM offset_page)
    OFFSET (SELECT row_offset FROM offset_page)
  )
  SELECT reply || jsonb_build_object(
    'data', (SELECT COALESCE(jsonb_agg(to_jsonb(page_rows) ORDER BY page_rows.email), '[]'::jsonb) FROM page_rows)
  )
  FROM offset_page);
END;
$$;
GRANT EXECUTE ON FUNCTION public.get_organization_members(uuid, integer, integer, text) TO authenticated;

CREATE FUNCTION public.update_member_role(p_user_id uuid, p_new_role text, p_org_id uuid, p_expected_role text)
RETURNS json
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_caller_id   uuid := private.require_active_user();
  v_caller_role text;
  v_may_give    text[];
  v_target_role text;
BEGIN
  IF p_new_role IS NULL OR p_new_role <> ALL (private.org_roles_managed_by('owner')) THEN
    RAISE EXCEPTION 'Invalid role: %', p_new_role
      USING ERRCODE = '22023';
  END IF;

  v_caller_role := private.lock_organization_as_manager(p_org_id);
  v_may_give := private.org_roles_managed_by(v_caller_role);

  SELECT m.org_role INTO v_target_role
  FROM public.organization_members m
  JOIN public.profiles p ON p.id = m.user_id AND p.deleted_at IS NULL
  WHERE m.organization_id = p_org_id
    AND m.user_id = p_user_id
    AND m.deleted_at IS NULL;

  IF v_target_role IS NULL THEN
    RAISE EXCEPTION 'User not found in organization' USING ERRCODE = 'P0002';
  END IF;

  IF p_new_role <> ALL (v_may_give) OR v_target_role <> ALL (v_may_give)
     OR (p_user_id = v_caller_id AND v_caller_role <> 'owner') THEN
    RAISE EXCEPTION 'Your role cannot make this change' USING ERRCODE = '42501';
  END IF;

  IF v_target_role IS DISTINCT FROM p_expected_role THEN
    RAISE EXCEPTION 'concurrent_modification' USING ERRCODE = '40001';
  END IF;

  IF v_target_role <> p_new_role THEN
    IF v_target_role = 'owner' AND NOT private.has_other_active_owner(p_org_id, p_user_id) THEN
      RAISE EXCEPTION 'The organization needs another active owner first' USING ERRCODE = 'ORG01';
    END IF;

    UPDATE public.organization_members
    SET org_role = p_new_role
    WHERE organization_id = p_org_id
      AND user_id = p_user_id
      AND deleted_at IS NULL;

    INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, before_data, after_data)
    VALUES (
      v_caller_id,
      'organization.member_role_changed',
      'user',
      p_user_id::text,
      jsonb_build_object('org_role', v_target_role, 'org_id', (SELECT public_id FROM public.organizations WHERE id = p_org_id)),
      jsonb_build_object('org_role', p_new_role, 'org_id', (SELECT public_id FROM public.organizations WHERE id = p_org_id))
    );
  END IF;

  RETURN json_build_object('id', p_user_id, 'org_role', p_new_role, 'organization_id', p_org_id);
EXCEPTION WHEN insufficient_privilege OR no_data_found THEN
  RETURN private.answer_recorded_refusal(SQLSTATE, SQLERRM, 'organization.change-role', p_user_id);
END;
$$;
GRANT EXECUTE ON FUNCTION public.update_member_role(uuid, text, uuid, text) TO authenticated;

CREATE FUNCTION public.remove_organization_member(p_org_id uuid, p_user_id uuid)
RETURNS json
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_caller_id   uuid := private.require_active_user();
  v_leaves      boolean := p_user_id IS NOT DISTINCT FROM v_caller_id;
  v_caller_role text;
  v_target_role text;
BEGIN
  IF v_leaves THEN
    v_caller_role := private.lock_organization_as_member(p_org_id);
  ELSE
    v_caller_role := private.lock_organization_as_manager(p_org_id);
  END IF;

  SELECT org_role INTO v_target_role
  FROM public.organization_members
  WHERE organization_id = p_org_id
    AND user_id = p_user_id
    AND deleted_at IS NULL;

  IF v_target_role IS NULL THEN
    RAISE EXCEPTION 'User not found in organization' USING ERRCODE = 'P0002';
  END IF;

  IF NOT v_leaves AND v_target_role <> ALL (private.org_roles_managed_by(v_caller_role)) THEN
    RAISE EXCEPTION 'Your role cannot remove a person with this role' USING ERRCODE = '42501';
  END IF;
  IF v_target_role = 'owner' AND NOT private.has_other_active_owner(p_org_id, p_user_id) THEN
    RAISE EXCEPTION 'The organization needs another active owner first' USING ERRCODE = 'ORG01';
  END IF;

  UPDATE public.organization_members
  SET deleted_at = now(),
      deleted_by = v_caller_id
  WHERE organization_id = p_org_id
    AND user_id = p_user_id
    AND deleted_at IS NULL;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, before_data, after_data)
  VALUES (
    v_caller_id,
    CASE WHEN v_leaves THEN 'organization.member_left' ELSE 'organization.member_removed' END,
    'user',
    p_user_id::text,
    jsonb_build_object('org_role', v_target_role, 'org_id', (SELECT public_id FROM public.organizations WHERE id = p_org_id)),
    NULL
  );

  RETURN json_build_object('id', p_user_id, 'organization_id', p_org_id);
END;
$$;
GRANT EXECUTE ON FUNCTION public.remove_organization_member(uuid, uuid) TO authenticated;
