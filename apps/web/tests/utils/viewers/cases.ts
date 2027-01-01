export type Person =
  | "admin"
  | "otherAdmin"
  | "formerAdmin"
  | "owner"
  | "member"
  | "southOwner"
  | "orgAdmin"
  | "southMember"
  | "invited"
  | "otherInvited"
  | "outsider"
  | "deactivated"
  | "former"
  | "newcomer"
  | "visitor";

type Listener = Exclude<Person, "visitor"> | "public";

export interface Step {
  before?: string;
  as?: Person | "service";
  do: string;
  hears: Record<string, readonly Listener[]>;
  mayAlsoHear?: Record<string, readonly Listener[]>;
  refuses?: { table: string; operation: "UPDATE" | "DELETE" };
  alters?: Record<string, readonly Person[]>;
  changesNothing?: true;
  cannotJoin?: readonly Person[];
}

export interface ViewerCase {
  name: string;
  plant?: string;
  steps: readonly Step[];
}

const ADMINS = ["admin", "otherAdmin"] as const;
const SOUTH = ["southOwner", "orgAdmin", "member", "southMember"] as const;
const SOUTH_MANAGERS = ["southOwner", "orgAdmin"] as const;
const BOTH_INVITED = ["invited", "otherInvited"] as const;

const id = (name: string) => `probe.id('${name}')`;
const invitationCode = (name: string) => `code of ${name}`;

export const READ_CALLS: Record<string, readonly string[]> = {
  find_my_organization: ["north", "south"].map(
    (name) => `find_my_organization(probe.public_id('${name}'))`,
  ),
  get_admin_audit_logs: ["get_admin_audit_logs(p_page_size => 100, p_date_from => now())"],
  get_admin_users: ["get_admin_users(p_page_size => 100, p_search => 'viewer-')"],
  get_all_legal_pages: ["get_all_legal_pages()"],
  get_app_invitations: ["get_app_invitations(p_page_size => 100, p_search => 'viewer-')"],
  get_app_settings: ["get_app_settings()"],
  get_email_template_history: ["get_email_template_history('viewer_email')"],
  get_email_template_version: ["get_email_template_version('viewer_email', 1)"],
  get_email_templates: ["get_email_templates()"],
  get_legal_page: ["get_legal_page('terms')", "get_legal_page('privacy')"],
  get_my_invitation: ["invited", "otherInvited", "outsider"].map(
    (name) => `get_my_invitation('${invitationCode(name)}')`,
  ),
  get_my_organizations: ["get_my_organizations()"],
  get_my_profile: ["get_my_profile()"],
  get_organization_invitations: ["north", "south"].map(
    (name) => `get_organization_invitations(${id(name)})`,
  ),
  get_organization_members: ["north", "south"].map(
    (name) => `get_organization_members(${id(name)})`,
  ),
  get_public_app_settings: ["get_public_app_settings()"],
};

const setProfile = (person: Person, values: string) =>
  `update public.profiles set ${values} where id = ${id(person)}`;
const setMembership = (person: Person, values: string) =>
  `update public.organization_members set ${values}
   where user_id = ${id(person)} and organization_id = ${id("south")}`;
const setInvitation = (person: Person, values: string) =>
  `update public.organization_invitations set ${values} where id = ${id(`invitation of ${person}`)}`;
const inviteOutsiderToTheApp = `insert into public.app_invitations (id, email, app_role, invited_by, code_hash, expires_at)
  values (${id("app invitation")}, 'viewer-outsider@example.test', 'admin', ${id("otherAdmin")},
          sha256(convert_to('${invitationCode("outsider")}', 'UTF8')), now() + interval '7 days')`;
const setAppInvitation = (values: string) =>
  `update public.app_invitations set ${values} where id = ${id("app invitation")}`;
const setSetting = (key: string, values: string) =>
  `update public.app_settings set ${values} where key = '${key}'`;
const setPage = (slug: string, values: string) =>
  `update public.legal_pages set ${values} where slug = '${slug}'`;

const PROFILE_CASES: ViewerCase[] = [
  {
    name: "a person in two Organizations changes their name",
    steps: [
      {
        as: "member",
        do: "select public.update_my_profile(now(), p_first_name => 'Zed')",
        hears: { profiles: ["owner", ...SOUTH, ...ADMINS] },
      },
    ],
  },
  {
    name: "a person outside every Organization changes their name",
    steps: [
      {
        as: "service",
        do: setProfile("outsider", "first_name = 'Zed'"),
        hears: { profiles: ["outsider", ...ADMINS] },
      },
    ],
  },
  {
    name: "a person changes only their theme",
    steps: [
      {
        as: "member",
        do: "select public.update_my_profile(now(), p_theme_preference => 'dark')",
        hears: { profiles: ["member", ...ADMINS] },
        alters: { get_my_profile: ["member"] },
      },
    ],
  },
  {
    name: "one statement changes the theme of a person and the name of another",
    steps: [
      {
        as: "service",
        do: `update public.profiles set
               theme_preference = case when id = ${id("outsider")} then 'dark' else theme_preference end,
               last_name = case when id = ${id("southMember")} then 'Zed' else last_name end
             where id in (${id("southMember")}, ${id("outsider")})`,
        hears: { profiles: ["outsider", ...SOUTH, ...ADMINS] },
      },
    ],
  },
  {
    name: "several people change in one statement",
    steps: [
      {
        as: "service",
        do: `update public.profiles set last_name = 'Zed'
             where id in (${id("member")}, ${id("southMember")}, ${id("outsider")})`,
        hears: { profiles: ["owner", "outsider", ...SOUTH, ...ADMINS] },
      },
    ],
  },
  {
    name: "a new column of the members read changes alone",
    steps: [
      {
        before: `alter table public.profiles add column nickname text;
          select probe.rewrite('get_organization_members', 'pr.avatar_url,', 'pr.avatar_url, pr.nickname,')`,
        as: "service",
        do: setProfile("southMember", "nickname = 'Zed'"),
        hears: { profiles: [...SOUTH, ...ADMINS] },
        alters: { get_organization_members: SOUTH },
      },
    ],
  },
  {
    name: "the Owner and an inviter change their address",
    steps: [
      {
        as: "service",
        do: setProfile("orgAdmin", "email = 'viewer-z@example.test'"),
        hears: { profiles: [...SOUTH, "invited", ...ADMINS] },
      },
      {
        as: "service",
        do: setProfile("southOwner", "email = 'viewer-y@example.test'"),
        hears: { profiles: [...SOUTH, ...BOTH_INVITED, ...ADMINS] },
      },
    ],
  },
  {
    name: "the inviter of an expired invitation changes their name",
    steps: [
      {
        before: setInvitation("invited", "expires_at = now() - interval '1 minute'"),
        as: "service",
        do: setProfile("orgAdmin", "first_name = 'Zed'"),
        hears: { profiles: [...SOUTH, ...ADMINS] },
      },
    ],
  },
  {
    name: "a Deactivated User is renamed, and comes back",
    steps: [
      {
        as: "service",
        do: setProfile("deactivated", "first_name = 'Zed'"),
        hears: { profiles: ["deactivated", ...SOUTH, ...ADMINS] },
        cannotJoin: ["deactivated"],
      },
      {
        as: "service",
        do: setProfile("deactivated", "is_active = true, deactivated_at = null"),
        hears: { profiles: ["deactivated", ...SOUTH, ...ADMINS] },
      },
    ],
  },
  {
    name: "an App Admin deactivates and reactivates a Member",
    steps: [
      {
        as: "admin",
        do: `select public.deactivate_user(${id("southMember")})`,
        hears: { profiles: [...SOUTH, ...ADMINS], audit_logs: ADMINS },
      },
      {
        as: "admin",
        do: `select public.reactivate_user(${id("southMember")})`,
        hears: { profiles: [...SOUTH, ...ADMINS], audit_logs: ADMINS },
      },
    ],
  },
  {
    name: "who invited is deactivated and reactivated",
    steps: [
      {
        as: "service",
        do: setProfile("orgAdmin", "is_active = false, deactivated_at = now()"),
        hears: { profiles: [...SOUTH, "invited", ...ADMINS] },
      },
      {
        as: "service",
        do: setProfile("orgAdmin", "is_active = true, deactivated_at = null"),
        hears: { profiles: [...SOUTH, "invited", ...ADMINS] },
      },
    ],
  },
  {
    name: "an App Admin loses the App Role and gets it back",
    plant: `insert into public.email_template_versions (template_key, version, name)
      values ('viewer_email', 1, 'Viewer')`,
    steps: [
      {
        as: "otherAdmin",
        do: `select public.update_user_app_role(${id("admin")}, 'standard', now())`,
        hears: { profiles: ADMINS, audit_logs: ["otherAdmin"] },
      },
      {
        as: "service",
        do: setProfile("outsider", "first_name = 'Zed'"),
        hears: { profiles: ["outsider", "otherAdmin"] },
      },
      {
        as: "otherAdmin",
        do: `select public.update_user_app_role(${id("admin")}, 'admin', now())`,
        hears: { profiles: ADMINS, audit_logs: ADMINS },
      },
    ],
  },
  {
    name: "a person signs up",
    steps: [
      {
        do: "select probe.sign_up('newcomer')",
        hears: { profiles: ["newcomer", ...ADMINS], audit_logs: ADMINS },
      },
    ],
  },
  {
    name: "a person without a Membership is deleted for good",
    steps: [
      {
        as: "service",
        do: `delete from public.profiles where id = ${id("outsider")}`,
        hears: { profiles: ["outsider", ...ADMINS] },
      },
    ],
  },
  {
    name: "a person who invited is deleted for good",
    steps: [
      {
        as: "service",
        do: `delete from public.profiles where id = ${id("orgAdmin")}`,
        hears: {
          profiles: ["orgAdmin", ...ADMINS],
          organization_members: ["southOwner", "member", "southMember"],
          organization_invitations: ["southOwner", "invited"],
        },
        mayAlsoHear: { organization_members: ["invited"] },
      },
    ],
  },
  {
    name: "a save that finds no Profile",
    steps: [
      {
        as: "service",
        do: "update public.profiles set first_name = 'Zed' where false",
        hears: {},
        changesNothing: true,
      },
    ],
  },
];

const MEMBERSHIP_CASES: ViewerCase[] = [
  {
    name: "the Owner removes a Member, who then misses a change, and comes back",
    steps: [
      {
        as: "southOwner",
        do: `select public.remove_organization_member(${id("south")}, ${id("southMember")})`,
        hears: { organization_members: SOUTH, audit_logs: ADMINS },
      },
      {
        as: "service",
        do: setMembership("orgAdmin", "org_role = 'admin'"),
        hears: { organization_members: ["southOwner", "orgAdmin", "member", "invited"] },
      },
      {
        as: "service",
        do: `insert into public.organization_members (organization_id, user_id, org_role)
             values (${id("south")}, ${id("southMember")}, 'member')`,
        hears: { organization_members: SOUTH },
      },
    ],
  },
  {
    name: "the Owner changes the Org Role of a Member",
    steps: [
      {
        as: "southOwner",
        do: `select public.update_member_role(${id("southMember")}, 'admin', ${id("south")}, 'member')`,
        hears: { organization_members: SOUTH, audit_logs: ADMINS },
      },
    ],
  },
  {
    name: "the last other Owner leaves and comes back",
    steps: [
      {
        as: "service",
        do: setMembership("southOwner", "deleted_at = now()"),
        hears: { organization_members: [...SOUTH, ...BOTH_INVITED] },
      },
      {
        as: "service",
        do: setMembership("southOwner", "deleted_at = null"),
        hears: { organization_members: [...SOUTH, ...BOTH_INVITED] },
      },
    ],
  },
  {
    name: "the only Owner stops being one and is one again",
    steps: [
      {
        as: "service",
        do: setMembership("southOwner", "org_role = 'member'"),
        hears: { organization_members: [...SOUTH, ...BOTH_INVITED] },
      },
      {
        as: "service",
        do: setMembership("southOwner", "org_role = 'owner'"),
        hears: { organization_members: [...SOUTH, ...BOTH_INVITED] },
      },
    ],
  },
  {
    name: "who invited is demoted and restored",
    steps: [
      {
        as: "service",
        do: setMembership("orgAdmin", "org_role = 'member'"),
        hears: { organization_members: [...SOUTH, "invited"] },
      },
      {
        as: "service",
        do: setMembership("orgAdmin", "org_role = 'admin'"),
        hears: { organization_members: [...SOUTH, "invited"] },
      },
    ],
  },
  {
    name: "a Membership is deleted for good",
    steps: [
      {
        as: "service",
        do: `delete from public.organization_members where user_id = ${id("southMember")}`,
        hears: { organization_members: SOUTH },
      },
    ],
  },
  {
    name: "the Membership that a former Member lost is corrected",
    steps: [
      {
        as: "service",
        do: setMembership("former", "deleted_by = user_id"),
        hears: { organization_members: [] },
      },
    ],
  },
];

const ORGANIZATION_CASES: ViewerCase[] = [
  {
    name: "the Owner renames the Organization",
    steps: [
      {
        as: "southOwner",
        do: `select public.update_organization_name(${id("south")}, 'Zed', now())`,
        hears: { organizations: [...SOUTH, ...BOTH_INVITED], audit_logs: ADMINS },
      },
    ],
  },
  {
    name: "an Organization without people is created and deleted",
    steps: [
      {
        as: "service",
        do: `insert into public.organizations (id, name) values (${id("empty")}, 'Empty')`,
        hears: { organizations: [] },
      },
      {
        as: "service",
        do: `delete from public.organizations where id = ${id("empty")}`,
        hears: { organizations: [] },
      },
    ],
  },
  {
    name: "an Organization is closed",
    steps: [
      {
        as: "service",
        do: `update public.organizations set deleted_at = now() where id = ${id("south")}`,
        hears: { organizations: [...SOUTH, ...BOTH_INVITED] },
      },
    ],
  },
  {
    name: "an Organization with Members and open invitations is deleted for good",
    steps: [
      {
        as: "service",
        do: `delete from public.organizations where id = ${id("south")}`,
        hears: {
          organizations: [],
          organization_members: SOUTH,
          organization_invitations: BOTH_INVITED,
        },
        mayAlsoHear: {
          organization_members: BOTH_INVITED,
          organization_invitations: SOUTH_MANAGERS,
        },
      },
    ],
  },
  {
    name: "a person is invited",
    steps: [
      {
        as: "orgAdmin",
        do: `select public.invite_to_organization(${id("south")}, 'viewer-outsider@example.test', 'member')`,
        hears: { organization_invitations: [...SOUTH_MANAGERS, "outsider"], audit_logs: ADMINS },
      },
    ],
  },
  {
    name: "an invitation is revoked",
    steps: [
      {
        as: "orgAdmin",
        do: `select public.revoke_organization_invitation(${id("south")}, ${id("invitation of invited")})`,
        hears: { organization_invitations: [...SOUTH_MANAGERS, "invited"], audit_logs: ADMINS },
      },
    ],
  },
  {
    name: "an invitation is accepted",
    steps: [
      {
        as: "invited",
        do: `select public.answer_my_invitation('${invitationCode("invited")}', true)`,
        hears: {
          organization_invitations: [...SOUTH_MANAGERS, "invited"],
          organization_members: [...SOUTH, "invited"],
          audit_logs: ADMINS,
        },
      },
    ],
  },
  {
    name: "an open invitation is deleted for good",
    steps: [
      {
        as: "service",
        do: `delete from public.organization_invitations where id = ${id("invitation of invited")}`,
        hears: { organization_invitations: [...SOUTH_MANAGERS, "invited"] },
      },
    ],
  },
];

const APP_INVITATION_CASES: ViewerCase[] = [
  {
    name: "a person without an account is invited to the app",
    steps: [
      {
        as: "admin",
        do: "select public.invite_to_app('viewer-nobody@example.test', 'standard')",
        hears: { app_invitations: ADMINS, audit_logs: ADMINS },
      },
    ],
  },
  {
    name: "a person who signed up is invited to the app, and the invitation is withdrawn",
    steps: [
      {
        as: "service",
        do: inviteOutsiderToTheApp,
        hears: { app_invitations: [...ADMINS, "outsider"] },
      },
      {
        as: "service",
        do: setAppInvitation("revoked_at = now()"),
        hears: { app_invitations: [...ADMINS, "outsider"] },
      },
      {
        as: "service",
        do: setAppInvitation("expires_at = now()"),
        hears: { app_invitations: [] },
      },
    ],
  },
  {
    name: "an App Admin sends an invitation to the app again, and withdraws one",
    steps: [
      {
        before: `insert into public.app_invitations (id, email, app_role, invited_by, code_hash, expires_at, created_at)
          values (${id("invitation sent again")}, 'viewer-nobody@example.test', 'standard', ${id("otherAdmin")}, sha256('nobody'),
                  now() + interval '7 days', now() - interval '1 hour')`,
        as: "admin",
        do: `select public.invite_to_app('viewer-nobody@example.test', 'admin', ${id("invitation sent again")})`,
        hears: { app_invitations: ADMINS, audit_logs: ADMINS },
      },
      {
        before: inviteOutsiderToTheApp,
        as: "admin",
        do: `select public.withdraw_app_invitation(${id("app invitation")})`,
        hears: { app_invitations: [...ADMINS, "outsider"], audit_logs: ADMINS },
      },
    ],
  },
  {
    name: "an invitation to the app is declined",
    steps: [
      {
        before: inviteOutsiderToTheApp,
        as: "outsider",
        do: `select public.answer_my_invitation('${invitationCode("outsider")}', false)`,
        hears: { app_invitations: [...ADMINS, "outsider"], audit_logs: ADMINS },
      },
    ],
  },
  {
    name: "an invitation to the app is accepted",
    steps: [
      {
        before: inviteOutsiderToTheApp,
        as: "outsider",
        do: `select public.answer_my_invitation('${invitationCode("outsider")}', true)`,
        hears: {
          app_invitations: [...ADMINS, "outsider"],
          profiles: [...ADMINS, "outsider"],
          audit_logs: [...ADMINS, "outsider"],
        },
      },
    ],
  },
  {
    name: "who invited to the app is demoted, restored, deactivated and reactivated",
    steps: [
      {
        before: inviteOutsiderToTheApp,
        as: "service",
        do: setProfile("otherAdmin", "app_role = 'standard'"),
        hears: { profiles: [...ADMINS, "outsider"] },
      },
      {
        as: "service",
        do: setProfile("otherAdmin", "app_role = 'admin'"),
        hears: { profiles: [...ADMINS, "outsider"] },
      },
      {
        as: "service",
        do: setProfile("otherAdmin", "is_active = false, deactivated_at = now()"),
        hears: { profiles: [...ADMINS, "outsider"] },
      },
      {
        as: "service",
        do: setProfile("otherAdmin", "is_active = true, deactivated_at = null"),
        hears: { profiles: [...ADMINS, "outsider"] },
      },
    ],
  },
  {
    name: "an open invitation to the app is deleted for good",
    steps: [
      {
        before: inviteOutsiderToTheApp,
        as: "service",
        do: `delete from public.app_invitations where id = ${id("app invitation")}`,
        hears: { app_invitations: [...ADMINS, "outsider"] },
      },
    ],
  },
];

const APP_CASES: ViewerCase[] = [
  {
    name: "a private setting is saved, published, saved again and unpublished",
    steps: [
      {
        as: "admin",
        do: `select public.update_app_setting('viewer_private', '"b"', now())`,
        hears: { app_settings: ADMINS, audit_logs: ADMINS },
      },
      {
        as: "service",
        do: setSetting("viewer_private", "is_public = true"),
        hears: { app_settings: [...ADMINS, "public"] },
      },
      {
        as: "service",
        do: setSetting("viewer_private", `value = '"c"'`),
        hears: { app_settings: [...ADMINS, "public"] },
      },
      {
        as: "service",
        do: setSetting("viewer_private", "is_public = false"),
        hears: { app_settings: [...ADMINS, "public"] },
      },
    ],
  },
  {
    name: "settings are added and deleted",
    steps: [
      {
        as: "service",
        do: `insert into public.app_settings (key, value, value_type) values ('email_viewer_new', 'true', 'boolean')`,
        hears: { app_settings: ADMINS },
      },
      {
        as: "service",
        do: "delete from public.app_settings where key = 'email_viewer_new'",
        hears: { app_settings: ADMINS },
      },
      {
        as: "service",
        do: "delete from public.app_settings where key = 'viewer_public'",
        hears: { app_settings: [...ADMINS, "public"] },
      },
    ],
  },
  {
    name: "a legal page is saved, published and unpublished",
    steps: [
      {
        as: "service",
        do: setPage("privacy", "title = 'Draft'"),
        hears: { legal_pages: ADMINS },
      },
      {
        as: "service",
        do: setPage("privacy", "is_published = true"),
        hears: { legal_pages: [...ADMINS, "public"] },
      },
      {
        as: "service",
        do: setPage("privacy", "is_published = false"),
        hears: { legal_pages: [...ADMINS, "public"] },
      },
    ],
  },
  {
    name: "legal pages are deleted and added",
    steps: [
      {
        as: "service",
        do: "delete from public.legal_pages where slug = 'privacy'",
        hears: { legal_pages: ADMINS },
      },
      {
        as: "service",
        do: "insert into public.legal_pages (slug, title) values ('privacy', 'Privacy')",
        hears: { legal_pages: ADMINS },
      },
      {
        as: "service",
        do: "delete from public.legal_pages where slug = 'terms'",
        hears: { legal_pages: [...ADMINS, "public"] },
      },
    ],
  },
  {
    name: "the versions of an email only grow",
    steps: [
      {
        as: "service",
        do: `select public.save_email_template_version(
               'viewer_email', 0, 'Viewer', null, ${id("admin")})`,
        hears: { email_template_versions: ADMINS, audit_logs: ADMINS },
      },
      {
        do: "update public.email_template_versions set name = 'Rewritten'",
        hears: {},
        refuses: { table: "email_template_versions", operation: "UPDATE" },
      },
      {
        do: "delete from public.email_template_versions",
        hears: {},
        refuses: { table: "email_template_versions", operation: "DELETE" },
      },
    ],
  },
  {
    name: "the Audit Log only grows",
    steps: [
      {
        do: `insert into public.audit_logs (actor_id, action) values (${id("member")}, 'viewer.more')`,
        hears: { audit_logs: ADMINS },
      },
      {
        do: "update public.audit_logs set action = 'viewer.less'",
        hears: {},
        refuses: { table: "audit_logs", operation: "UPDATE" },
      },
      {
        do: "delete from public.audit_logs",
        hears: {},
        refuses: { table: "audit_logs", operation: "DELETE" },
      },
    ],
  },
];

export const VIEWER_CASES: readonly ViewerCase[] = [
  ...PROFILE_CASES,
  ...MEMBERSHIP_CASES,
  ...ORGANIZATION_CASES,
  ...APP_INVITATION_CASES,
  ...APP_CASES,
];
