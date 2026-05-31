import { ADMIN_BREADCRUMB_SEGMENTS } from "@/lib/routes";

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
  dashboard: "Dashboard",
  account: "Account",
  [ADMIN_BREADCRUMB_SEGMENTS.users]: "Users",
  [ADMIN_BREADCRUMB_SEGMENTS.auditLogs]: "Audit logs",
  [ADMIN_BREADCRUMB_SEGMENTS.settings]: "Settings",
  // Account tab segments — matches ACCOUNT_TABS in @/lib/routes.
  // Hardcoded for simplicity; the three tabs are intentionally stable.
  profile: "Profile",
  security: "Security",
  appearance: "Appearance",
};

/**
 * Builds a breadcrumb trail from an absolute pathname.
 *
 * The area root (portal/admin) is OMITTED from the trail: the sidebar shell already
 * communicates which area you are in, so repeating it is redundant (and on the area
 * dashboard it would be a self-link). The breadcrumb shows your location WITHIN the
 * area, not the area itself. So `/admin/account` -> `Account`, and a future
 * `/admin/users/123/sessions` -> `Users > 123 > Sessions`.
 *
 * Policy: agent-os/standards/frontend/navigation-patterns.md (Breadcrumb policy)
 * Decision: docs/decisions/0116-breadcrumb-omits-area-root.md
 */
export function buildCrumbs(pathname: string): Crumb[] {
  const segments = pathname.split("/").filter(Boolean);
  const crumbs: Crumb[] = [];
  segments.forEach((seg, i) => {
    if (i === 0 && (seg === "portal" || seg === "admin")) return;
    crumbs.push({
      label: SEGMENT_LABELS[seg] ?? seg,
      href: `/${segments.slice(0, i + 1).join("/")}`,
    });
  });
  return crumbs;
}
