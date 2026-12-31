-- replaces get_organization_invitations from 20260101000300_invitations.sql
CREATE OR REPLACE FUNCTION public.get_organization_invitations(p_org_id uuid)
RETURNS json
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_org_admin(p_org_id) THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
  END IF;

  RETURN (
    SELECT COALESCE(
      json_agg(
        json_build_object(
          'id', i.id,
          'email', i.email,
          'org_role', i.org_role,
          'created_at', i.created_at,
          'expires_at', i.expires_at,
          'is_usable', public.can_be_used(i)
        )
        ORDER BY i.email
      ),
      '[]'::json
    )
    FROM public.organization_invitations i
    WHERE i.organization_id = p_org_id AND i.accepted_at IS NULL AND i.revoked_at IS NULL
  );
END;
$$;
