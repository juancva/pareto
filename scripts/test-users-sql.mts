import {
  PENDING_INVITATION_CODE,
  TEST_ORGANIZATIONS,
  TEST_USERS,
  type TestUser,
} from "../apps/web/lib/dev-toolbar/test-users.ts";

type TestOrganizations = Record<
  keyof typeof TEST_ORGANIZATIONS,
  { publicId: string; name: string }
>;

export interface TestUserList {
  users: readonly TestUser[];
  organizations: TestOrganizations;
  invitationCode: string;
}

const LIST_OF_THE_TOOLBAR: TestUserList = {
  users: TEST_USERS,
  organizations: TEST_ORGANIZATIONS,
  invitationCode: PENDING_INVITATION_CODE,
};

const asJsonb = (value: unknown) => `'${JSON.stringify(value).replaceAll("'", "''")}'::jsonb`;

function hasOneMember(organization: keyof TestOrganizations, users: readonly TestUser[]): boolean {
  const memberships = users.flatMap((user) => user.memberships);
  return memberships.filter((membership) => membership.organization === organization).length === 1;
}

function wantedUsers({ users, organizations, invitationCode }: TestUserList): string {
  const rows = users.map(({ invitation, memberships, ...user }) => ({
    email: user.email,
    first_name: user.firstName,
    last_name: user.lastName,
    app_role: user.role === "Admin" ? "admin" : "standard",
    is_deactivated: user.isDeactivated ?? false,
    memberships: Object.fromEntries(
      memberships.map(({ organization, orgRole }) => [
        organizations[organization].publicId,
        orgRole,
      ]),
    ),
    alone_in: memberships
      .filter(({ organization }) => hasOneMember(organization, users))
      .map(({ organization }) => organizations[organization].publicId),
    invited_to: invitation && organizations[invitation.organization].publicId,
    invited_as: invitation?.orgRole,
    code: invitation && invitationCode,
  }));
  return `jsonb_to_recordset(${asJsonb(rows)}) AS wanted(
    email text, first_name text, last_name text, app_role text, is_deactivated boolean,
    memberships jsonb, alone_in text[], invited_to text, invited_as text, code text
  )`;
}

export const findUsersOutOfTheirCase = (list = LIST_OF_THE_TOOLBAR) => `
SELECT wanted.email, login.id IS NULL AS is_missing
FROM ${wantedUsers(list)}
LEFT JOIN auth.users login ON login.email = wanted.email
LEFT JOIN public.profiles p
  ON p.id = identity_private.user_for_supabase_subject(login.id) AND p.deleted_at IS NULL
WHERE (
  identity_private.usable_supabase_subject(p.id) IS NOT NULL
  AND p.app_role = wanted.app_role
  AND p.is_active <> wanted.is_deactivated
  AND wanted.memberships = (
    SELECT coalesce(jsonb_object_agg(o.public_id, m.org_role), '{}')
    FROM public.organization_members m
    JOIN public.organizations o ON o.id = m.organization_id AND o.deleted_at IS NULL
    WHERE m.user_id = p.id AND m.deleted_at IS NULL
  )
  AND NOT EXISTS (
    SELECT 1 FROM public.organization_members m
    JOIN public.organizations o ON o.id = m.organization_id
    WHERE o.public_id = ANY (wanted.alone_in) AND m.user_id <> p.id AND m.deleted_at IS NULL
  )
  AND (wanted.code IS NULL OR EXISTS (
    SELECT 1 FROM public.organization_invitations i
    JOIN public.organizations o ON o.id = i.organization_id
    WHERE i.code_hash = sha256(convert_to(wanted.code, 'UTF8')) AND public.can_be_used(i)
      AND i.email = wanted.email AND i.org_role = wanted.invited_as AND o.public_id = wanted.invited_to
  ))
) IS NOT TRUE`;

export const createMissingUsers = (list = LIST_OF_THE_TOOLBAR) => `
DO $create$
DECLARE
  v_user        record;
  v_id          uuid;
  v_deactivated uuid[] := '{}';
BEGIN
  INSERT INTO public.organizations (public_id, name)
  SELECT "publicId", name
  FROM jsonb_to_recordset(${asJsonb(Object.values(list.organizations))}) AS o("publicId" text, name text)
  ON CONFLICT (public_id) DO NOTHING;

  FOR v_user IN
    SELECT * FROM ${wantedUsers(list)}
    WHERE NOT EXISTS (SELECT 1 FROM auth.users login WHERE login.email = wanted.email)
    ORDER BY wanted.code IS NOT NULL
  LOOP
    v_id := gen_random_uuid();

    INSERT INTO auth.users (
      id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change, email_change_token_new
    ) VALUES (
      v_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', v_user.email,
      extensions.crypt(encode(extensions.gen_random_bytes(32), 'hex'), extensions.gen_salt('bf')), now(),
      '{"provider": "email", "providers": ["email"]}',
      jsonb_build_object('first_name', v_user.first_name, 'last_name', v_user.last_name),
      now(), now(), '', '', '', ''
    );
    INSERT INTO auth.identities (user_id, provider, provider_id, identity_data, last_sign_in_at, created_at, updated_at)
    VALUES (v_id, 'email', v_id::text, jsonb_build_object('sub', v_id, 'email', v_user.email), now(), now(), now());

    UPDATE public.profiles SET first_name = v_user.first_name, last_name = v_user.last_name WHERE id = v_id;
    IF v_user.app_role = 'admin' THEN
      PERFORM identity_private.promote_to_admin(v_user.email);
    END IF;

    INSERT INTO public.organization_members (organization_id, user_id, org_role)
    SELECT o.id, v_id, m.value
    FROM jsonb_each_text(v_user.memberships) m
    JOIN public.organizations o ON o.public_id = m.key;

    INSERT INTO public.organization_invitations (organization_id, email, org_role, invited_by, code_hash, expires_at)
    SELECT o.id, v_user.email, v_user.invited_as, m.user_id, sha256(convert_to(v_user.code, 'UTF8')), now() + interval '10 years'
    FROM public.organizations o
    JOIN public.organization_members m ON m.organization_id = o.id AND m.org_role = 'owner' AND m.deleted_at IS NULL
    JOIN public.profiles p ON p.id = m.user_id AND p.is_active AND p.deleted_at IS NULL
    WHERE o.public_id = v_user.invited_to
    ORDER BY m.created_at, m.id
    LIMIT 1;
    IF v_user.invited_to IS NOT NULL AND NOT FOUND THEN
      RAISE EXCEPTION 'Nobody can invite %: % has no active owner', v_user.email, v_user.invited_to;
    END IF;

    IF v_user.is_deactivated THEN
      v_deactivated := v_deactivated || v_id;
    END IF;
  END LOOP;

  SET LOCAL ROLE service_role;
  UPDATE public.profiles SET is_active = false, deactivated_at = now() WHERE id = ANY (v_deactivated);
END;
$create$`;
