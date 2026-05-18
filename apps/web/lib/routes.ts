/**
 * Canonical pathname strings and related URL segments (single source of truth).
 * Use for: sidebar links, Next.js redirects, `router.push`, tests, breadcrumb maps.
 *
 * @see agent-os/standards/global/naming-conventions.md (Canonical pathname constants)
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

/** Canonical account URL — shared by all roles. Not portal- or admin-prefixed. */
export const ACCOUNT_ROUTE = "/account" as const;

export const PORTAL_ROUTES = {
  dashboard: "/portal/dashboard",
  account: ACCOUNT_ROUTE,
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
  account: ACCOUNT_ROUTE,
} as const;

/** Keys for `SiteHeader` `ROUTE_LABELS` under `/admin/*` (last URL segment per path). */
export const ADMIN_BREADCRUMB_SEGMENTS = {
  dashboard: lastPathSegment(ADMIN_ROUTES.dashboard),
  users: lastPathSegment(ADMIN_ROUTES.users),
  auditLogs: lastPathSegment(ADMIN_ROUTES.auditLogs),
  settings: lastPathSegment(ADMIN_ROUTES.settings),
  account: lastPathSegment(ADMIN_ROUTES.account),
} as const;
