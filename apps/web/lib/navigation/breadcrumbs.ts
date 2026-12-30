import { EMAIL_NAMES } from "@/lib/emails/email-templates";
import { ACCOUNT_TAB_LABELS, ADMIN_SETTINGS_TAB_LABELS, openOrganization } from "@/lib/routes";

export interface Crumb {
  label: string;
  href: string;
}

const SEGMENT_LABELS: Record<string, string> = {
  dashboard: "Dashboard",
  account: "Account",
  organization: "Organization",
  users: "Users",
  "audit-logs": "Audit logs",
  emails: "Emails",
  settings: "Settings",
  ...EMAIL_NAMES,
  ...ACCOUNT_TAB_LABELS,
  ...ADMIN_SETTINGS_TAB_LABELS,
};

export function buildCrumbs(pathname: string, organizationHref?: string): Crumb[] {
  const organization = openOrganization(pathname);
  const root = organization?.root ?? /^\/(?:portal|admin)(?=\/|$)/.exec(pathname)?.[0] ?? "";
  const href = (organization && organizationHref) ?? root;
  if (organization && root === pathname) return [{ label: "Dashboard", href }];

  const segments = pathname.slice(root.length).split("/").filter(Boolean);
  return segments.map((segment, i) => ({
    label: SEGMENT_LABELS[segment] ?? segment,
    href: `${href}/${segments.slice(0, i + 1).join("/")}`,
  }));
}
