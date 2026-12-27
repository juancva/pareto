import {
  ACCOUNT_TAB_LABELS,
  ADMIN_BREADCRUMB_SEGMENTS,
  ADMIN_SETTINGS_TAB_LABELS,
  openOrganizationRoot,
} from "@/lib/routes";

export interface Crumb {
  label: string;
  href: string;
}

const SEGMENT_LABELS: Record<string, string> = {
  dashboard: "Dashboard",
  account: "Account",
  organization: "Organization",
  [ADMIN_BREADCRUMB_SEGMENTS.users]: "Users",
  [ADMIN_BREADCRUMB_SEGMENTS.auditLogs]: "Audit logs",
  [ADMIN_BREADCRUMB_SEGMENTS.settings]: "Settings",
  ...ACCOUNT_TAB_LABELS,
  ...ADMIN_SETTINGS_TAB_LABELS,
};

export function buildCrumbs(pathname: string): Crumb[] {
  const organization = openOrganizationRoot(pathname);
  const organizationPath = organization ? pathname.split("/").slice(0, 4).join("/") : null;
  if (organization && organizationPath === pathname)
    return [{ label: "Dashboard", href: organization }];

  const root = organization ?? /^\/(?:portal|admin)(?=\/|$)/.exec(pathname)?.[0] ?? "";
  const segments = pathname
    .slice((organizationPath ?? root).length)
    .split("/")
    .filter(Boolean);
  return segments.map((segment, i) => ({
    label: SEGMENT_LABELS[segment] ?? segment,
    href: `${root}/${segments.slice(0, i + 1).join("/")}`,
  }));
}
