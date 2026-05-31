import { ADMIN_BREADCRUMB_SEGMENTS, ADMIN_ROUTES, PORTAL_ROUTES } from "@/lib/routes";

export interface Crumb {
  label: string;
  href: string;
}

/**
 * Human-readable label map for URL segments.
 * `account` covers both the area-relative twin routes (/portal/account, /admin/account)
 * and the legacy /account page when visited directly via URL.
 */
const SEGMENT_LABELS: Record<string, string> = {
  portal: "Portal",
  dashboard: "Dashboard",
  account: "Account",
  admin: "Admin",
  [ADMIN_BREADCRUMB_SEGMENTS.users]: "Users",
  [ADMIN_BREADCRUMB_SEGMENTS.auditLogs]: "Audit logs",
  [ADMIN_BREADCRUMB_SEGMENTS.settings]: "Settings",
};

/**
 * Builds a breadcrumb trail from an absolute pathname.
 * The first portal/admin segment links to that area's dashboard (its real root);
 * all other segments link to their own path prefix. A crumb labeled "Portal"
 * must navigate to the portal, not the marketing home.
 */
export function buildCrumbs(pathname: string): Crumb[] {
  const segments = pathname.split("/").filter(Boolean);
  return segments.map((seg, i) => {
    const isAppAreaRoot = i === 0 && (seg === "portal" || seg === "admin");
    const appAreaHref = seg === "portal" ? PORTAL_ROUTES.dashboard : ADMIN_ROUTES.dashboard;
    return {
      label: SEGMENT_LABELS[seg] ?? seg,
      href: isAppAreaRoot ? appAreaHref : `/${segments.slice(0, i + 1).join("/")}`,
    };
  });
}
