const ADMIN_BASE = "/admin";
const PORTAL_BASE = "/portal";

export function isUnderAdmin(pathname: string): boolean {
  return pathname === ADMIN_BASE || pathname.startsWith(`${ADMIN_BASE}/`);
}

export function isUnderPortal(pathname: string): boolean {
  return pathname === PORTAL_BASE || pathname.startsWith(`${PORTAL_BASE}/`);
}

export const PORTAL_ROUTES = {
  home: PORTAL_BASE,
  account: `${PORTAL_BASE}/account`,
} as const;

const ORGANIZATION_ID = /^org_[1-9A-HJ-NP-Za-km-z]{16}$/;
export const isOrganizationId = (value: string) => ORGANIZATION_ID.test(value);

export const organizationRoot = (publicId: string) => `${PORTAL_BASE}/o/${publicId}`;

export const organizationPageOf = (root: string) => `${root}/organization`;

interface OpenOrganization {
  root: string;
  publicId: string;
}

export function openOrganization(pathname: string): OpenOrganization | null {
  const [root, publicId = ""] = /^\/portal\/o\/([^/]+)(?=\/|$)/.exec(pathname) ?? [];
  return root && isOrganizationId(publicId) ? { root, publicId } : null;
}

export const INVITATION_ROUTE = "/invitation";

export const invitationPath = (code: string) =>
  `${INVITATION_ROUTE}?token=${encodeURIComponent(code)}`;

export const AUTH_ROUTES = {
  logout: "/logout",
} as const;

export const ADMIN_ROUTES = {
  root: ADMIN_BASE,
  dashboard: `${ADMIN_BASE}/dashboard`,
  users: `${ADMIN_BASE}/users`,
  auditLogs: `${ADMIN_BASE}/audit-logs`,
  emails: `${ADMIN_BASE}/emails`,
  settings: `${ADMIN_BASE}/settings`,
  account: `${ADMIN_BASE}/account`,
} as const;

export const PEOPLE_TAB_PARAM = "people";

export const APP_PEOPLE_TAB_LABELS = {
  users: "Users",
  pending: "Pending invitations",
} as const;
export type AppPeopleTab = keyof typeof APP_PEOPLE_TAB_LABELS;
export const DEFAULT_APP_PEOPLE_TAB = "users" satisfies AppPeopleTab;

export const ORGANIZATION_PEOPLE_TAB_LABELS = {
  members: "Members",
  pending: "Pending invitations",
} as const;
export type OrganizationPeopleTab = keyof typeof ORGANIZATION_PEOPLE_TAB_LABELS;
export const DEFAULT_ORGANIZATION_PEOPLE_TAB = "members" satisfies OrganizationPeopleTab;

export const LEGAL_SUBTAB_PARAM = "subtab";

export const emailEditorPath = (key: string) => `${ADMIN_ROUTES.emails}/${key}`;

export const fillsTheScreen = (pathname: string) => pathname.startsWith(emailEditorPath(""));

export const ACCOUNT_TABS = ["profile", "security", "appearance"] as const;
export type AccountTab = (typeof ACCOUNT_TABS)[number];
export const DEFAULT_ACCOUNT_TAB = "profile" satisfies AccountTab;

export const ACCOUNT_TAB_LABELS: Record<AccountTab, string> = {
  profile: "Profile",
  security: "Security",
  appearance: "Appearance",
};

export function isAccountTab(value: string): value is AccountTab {
  return (ACCOUNT_TABS as readonly string[]).includes(value);
}

export const ADMIN_SETTINGS_TAB_LABELS = {
  general: "General",
  legal: "Legal",
} as const;
export type AdminSettingsTab = keyof typeof ADMIN_SETTINGS_TAB_LABELS;
export const DEFAULT_ADMIN_SETTINGS_TAB = "general" satisfies AdminSettingsTab;

export function isAdminSettingsTab(value: string): value is AdminSettingsTab {
  return Object.hasOwn(ADMIN_SETTINGS_TAB_LABELS, value);
}
