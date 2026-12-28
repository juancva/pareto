import {
  formatPublicId,
  parsePublicId,
  type PublicIdOutput,
  type PublicIdSelector,
  type PublicResource,
} from "@repo/utils";

const ADMIN_BASE = "/admin";
const PORTAL_BASE = "/portal";

export function isUnderAdmin(pathname: string): boolean {
  return pathname === ADMIN_BASE || pathname.startsWith(`${ADMIN_BASE}/`);
}

export function isUnderPortal(pathname: string): boolean {
  return pathname === PORTAL_BASE || pathname.startsWith(`${PORTAL_BASE}/`);
}

function lastPathSegment(pathname: string): string {
  const parts = pathname.split("/").filter(Boolean);
  return parts[parts.length - 1] ?? "";
}

export const PORTAL_ROUTES = {
  home: PORTAL_BASE,
  account: `${PORTAL_BASE}/account`,
} as const;

export const parseOrganizationId = (value: string) => parsePublicId("org", value);

export const organizationRoot = (organization: PublicResource, output: PublicIdOutput) =>
  `${PORTAL_BASE}/o/${formatPublicId("org", organization, output)}`;

export const organizationPageOf = (root: string) => `${root}/organization`;

interface OpenOrganization {
  root: string;
  selector: PublicIdSelector;
}

export function openOrganization(pathname: string): OpenOrganization | null {
  const [root, segment = ""] = /^\/portal\/o\/([^/]+)(?=\/|$)/.exec(pathname) ?? [];
  const selector = parseOrganizationId(segment);
  return root && selector ? { root, selector } : null;
}

export const INVITATION_ROUTE = "/invitation";

export const AUTH_ROUTES = {
  logout: "/logout",
} as const;

export const ADMIN_ROUTES = {
  root: ADMIN_BASE,
  dashboard: `${ADMIN_BASE}/dashboard`,
  users: `${ADMIN_BASE}/users`,
  auditLogs: `${ADMIN_BASE}/audit-logs`,
  auditLogLegacy: `${ADMIN_BASE}/audit-log`,
  settings: `${ADMIN_BASE}/settings`,
  account: `${ADMIN_BASE}/account`,
} as const;

export const ACCOUNT_TABS = ["profile", "security", "appearance"] as const;
export type AccountTab = (typeof ACCOUNT_TABS)[number];
export const DEFAULT_ACCOUNT_TAB = "profile" satisfies AccountTab;

export const ADMIN_BREADCRUMB_SEGMENTS = {
  dashboard: lastPathSegment(ADMIN_ROUTES.dashboard),
  users: lastPathSegment(ADMIN_ROUTES.users),
  auditLogs: lastPathSegment(ADMIN_ROUTES.auditLogs),
  settings: lastPathSegment(ADMIN_ROUTES.settings),
} as const;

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
  notifications: "Notifications",
  legal: "Legal",
} as const;
export type AdminSettingsTab = keyof typeof ADMIN_SETTINGS_TAB_LABELS;
export const DEFAULT_ADMIN_SETTINGS_TAB = "general" satisfies AdminSettingsTab;

export function isAdminSettingsTab(value: string): value is AdminSettingsTab {
  return Object.hasOwn(ADMIN_SETTINGS_TAB_LABELS, value);
}
