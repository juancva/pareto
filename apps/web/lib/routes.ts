/**
 * Canonical pathname strings and related URL segments (single source of truth).
 * Use for: sidebar links, Next.js redirects, `router.push`, tests, breadcrumb maps.
 *
 * @see ~/.claude/skills/standards/reference/code-quality.md (Canonical pathname constants)
 */

const ADMIN_BASE = "/admin";
const PORTAL_BASE = "/portal";

/** True when pathname is `/admin` or anywhere under it. */
export function isUnderAdmin(pathname: string): boolean {
  return pathname === ADMIN_BASE || pathname.startsWith(`${ADMIN_BASE}/`);
}

/** True when pathname is `/portal` or anywhere under it. */
export function isUnderPortal(pathname: string): boolean {
  return pathname === PORTAL_BASE || pathname.startsWith(`${PORTAL_BASE}/`);
}

function lastPathSegment(pathname: string): string {
  const parts = pathname.split("/").filter(Boolean);
  return parts[parts.length - 1] ?? "";
}

/**
 * Legacy top-level account URL. This `/account` page still exists as a direct-URL
 * destination, but no nav links point to it — the live account area is the
 * area-relative twin PORTAL_ROUTES.account / ADMIN_ROUTES.account.
 */
export const ACCOUNT_ROUTE = "/account" as const;

export const PORTAL_ROUTES = {
  dashboard: "/portal/dashboard",
  account: "/portal/account",
} as const;

export const AUTH_ROUTES = {
  logout: "/logout",
} as const;

export const ADMIN_ROUTES = {
  root: ADMIN_BASE,
  dashboard: `${ADMIN_BASE}/dashboard`,
  users: `${ADMIN_BASE}/users`,
  auditLogs: `${ADMIN_BASE}/audit-logs`,
  /** Legacy segment; use only as a redirect `source`, not for new links. */
  auditLogLegacy: `${ADMIN_BASE}/audit-log`,
  settings: `${ADMIN_BASE}/settings`,
  /** Area-relative twin of PORTAL_ROUTES.account; keeps admins in the admin shell. */
  account: `${ADMIN_BASE}/account`,
} as const;

/**
 * Account tab segments. SSoT for route validation, redirect target, and breadcrumb labels.
 * The base routes (PORTAL_ROUTES.account / ADMIN_ROUTES.account) stay as-is; the default
 * tab link is built in useNavState by appending `/${DEFAULT_ACCOUNT_TAB}`.
 */
export const ACCOUNT_TABS = ["profile", "security", "appearance"] as const;
export type AccountTab = (typeof ACCOUNT_TABS)[number];
export const DEFAULT_ACCOUNT_TAB = "profile" satisfies AccountTab;

/** Last URL segment for each admin breadcrumb path. SSoT for `buildCrumbs` label map. */
export const ADMIN_BREADCRUMB_SEGMENTS = {
  dashboard: lastPathSegment(ADMIN_ROUTES.dashboard),
  users: lastPathSegment(ADMIN_ROUTES.users),
  auditLogs: lastPathSegment(ADMIN_ROUTES.auditLogs),
  settings: lastPathSegment(ADMIN_ROUTES.settings),
} as const;

/** Display labels for account tabs. SSoT consumed by AccountTabs (triggers) and breadcrumbs (SEGMENT_LABELS). */
export const ACCOUNT_TAB_LABELS: Record<AccountTab, string> = {
  profile: "Profile",
  security: "Security",
  appearance: "Appearance",
};

/** Type guard: narrows a raw string to AccountTab (replaces manual `as AccountTab` casts in route pages). */
export function isAccountTab(value: string): value is AccountTab {
  return (ACCOUNT_TABS as readonly string[]).includes(value);
}
