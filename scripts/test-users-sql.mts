import {
  PENDING_INVITATION_CODE,
  TEST_WORKSPACES,
  TEST_USERS,
  type TestUser,
} from "../apps/web/lib/dev-toolbar/test-users.ts";

type TestWorkspaces = Record<keyof typeof TEST_WORKSPACES, { publicId: string; name: string }>;

export interface TestUserList {
  users: readonly TestUser[];
  workspaces: TestWorkspaces;
  invitationCode: string;
}

const LIST_OF_THE_TOOLBAR: TestUserList = {
  users: TEST_USERS,
  workspaces: TEST_WORKSPACES,
  invitationCode: PENDING_INVITATION_CODE,
};

const asJsonb = (value: unknown) => `'${JSON.stringify(value).replaceAll("'", "''")}'::jsonb`;

function hasOneMember(workspace: keyof TestWorkspaces, users: readonly TestUser[]): boolean {
  const memberships = users.flatMap((user) => user.memberships);
  return memberships.filter((membership) => membership.workspace === workspace).length === 1;
}

function wantedUsers({ users, workspaces, invitationCode }: TestUserList): string {
  const rows = users.map(({ invitation, memberships, ...user }) => ({
    email: user.email,
    first_name: user.firstName,
    last_name: user.lastName,
    app_role: user.isAppAdmin ? "admin" : "standard",
    is_deactivated: user.isDeactivated ?? false,
    memberships: Object.fromEntries(
      memberships.map(({ workspace, workspaceRole }) => [
        workspaces[workspace].publicId,
        workspaceRole,
      ]),
    ),
    alone_in: memberships
      .filter(({ workspace }) => hasOneMember(workspace, users))
      .map(({ workspace }) => workspaces[workspace].publicId),
    invited_to: invitation && workspaces[invitation.workspace].publicId,
    invited_as: invitation?.workspaceRole,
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
  ON p.id = private.user_for_supabase_subject(login.id) AND p.deleted_at IS NULL
WHERE (
  private.usable_supabase_subject(p.id) IS NOT NULL
  AND p.app_role = wanted.app_role
  AND p.is_active <> wanted.is_deactivated
  AND wanted.memberships = (
    SELECT coalesce(jsonb_object_agg(w.public_id, m.workspace_role), '{}')
    FROM public.workspace_members m
    JOIN public.workspaces w ON w.id = m.workspace_id AND w.deleted_at IS NULL
    WHERE m.user_id = p.id AND m.deleted_at IS NULL
  )
  AND NOT EXISTS (
    SELECT 1 FROM public.workspace_members m
    JOIN public.workspaces w ON w.id = m.workspace_id
    WHERE w.public_id = ANY (wanted.alone_in) AND m.user_id <> p.id AND m.deleted_at IS NULL
  )
  AND (wanted.code IS NULL OR EXISTS (
    SELECT 1 FROM public.workspace_invitations i
    JOIN public.workspaces w ON w.id = i.workspace_id
    WHERE i.code_hash = sha256(convert_to(wanted.code, 'UTF8')) AND private.can_be_used(i)
      AND i.email = wanted.email AND i.workspace_role = wanted.invited_as AND w.public_id = wanted.invited_to
  ))
) IS NOT TRUE`;

export const createMissingUsers = (list = LIST_OF_THE_TOOLBAR) => `
DO $create$
DECLARE
  v_user        record;
  v_id          uuid;
  v_deactivated uuid[] := '{}';
BEGIN
  INSERT INTO public.workspaces (public_id, name)
  SELECT "publicId", name
  FROM jsonb_to_recordset(${asJsonb(Object.values(list.workspaces))}) AS o("publicId" text, name text)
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
      PERFORM private.promote_to_admin(v_user.email);
    END IF;

    INSERT INTO public.workspace_members (workspace_id, user_id, workspace_role)
    SELECT w.id, v_id, m.value
    FROM jsonb_each_text(v_user.memberships) m
    JOIN public.workspaces w ON w.public_id = m.key;

    INSERT INTO public.workspace_invitations (workspace_id, email, workspace_role, invited_by, code_hash, expires_at)
    SELECT w.id, v_user.email, v_user.invited_as, m.user_id, sha256(convert_to(v_user.code, 'UTF8')), now() + interval '10 years'
    FROM public.workspaces w
    JOIN public.workspace_members m ON m.workspace_id = w.id AND m.workspace_role = 'owner' AND m.deleted_at IS NULL
    JOIN public.profiles p ON p.id = m.user_id AND p.is_active AND p.deleted_at IS NULL
    WHERE w.public_id = v_user.invited_to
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
