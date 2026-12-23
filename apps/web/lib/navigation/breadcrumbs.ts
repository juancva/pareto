import {
  ACCOUNT_TAB_LABELS,
  ADMIN_BREADCRUMB_SEGMENTS,
  ADMIN_SETTINGS_TAB_LABELS,
} from "@/lib/routes";

export interface Crumb {
  label: string;
  href: string;
}

const SEGMENT_LABELS: Record<string, string> = {
  dashboard: "Dashboard",
  account: "Account",
  [ADMIN_BREADCRUMB_SEGMENTS.users]: "Users",
  [ADMIN_BREADCRUMB_SEGMENTS.auditLogs]: "Audit logs",
  [ADMIN_BREADCRUMB_SEGMENTS.settings]: "Settings",
  ...ACCOUNT_TAB_LABELS,
  ...ADMIN_SETTINGS_TAB_LABELS,
};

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
