import { MARKETING_LOGO } from "@/lib/marketing/site-config";
import { ADMIN_BREADCRUMB_SEGMENTS } from "@/lib/routes";

export interface Crumb {
  label: string;
  href: string;
}

/**
 * Human-readable label map for URL segments.
 * `account` is kept so the dead /account page still breadcrumbs correctly
 * when visited directly via URL.
 */
const SEGMENT_LABELS: Record<string, string> = {
  portal: "Portal",
  dashboard: "Dashboard",
  profile: "Profile",
  account: "Account",
  admin: "Admin",
  [ADMIN_BREADCRUMB_SEGMENTS.users]: "Users",
  [ADMIN_BREADCRUMB_SEGMENTS.auditLogs]: "Audit logs",
  [ADMIN_BREADCRUMB_SEGMENTS.settings]: "Settings",
};

/**
 * Builds a breadcrumb trail from an absolute pathname.
 * The first portal/admin segment links back to the marketing home (`/`);
 * all other segments link to their own path prefix.
 */
export function buildCrumbs(pathname: string): Crumb[] {
  const segments = pathname.split("/").filter(Boolean);
  return segments.map((seg, i) => {
    const isAppAreaRoot = i === 0 && (seg === "portal" || seg === "admin");
    return {
      label: SEGMENT_LABELS[seg] ?? seg,
      href: isAppAreaRoot ? MARKETING_LOGO.url : `/${segments.slice(0, i + 1).join("/")}`,
    };
  });
}
