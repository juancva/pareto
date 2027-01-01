import { ACCOUNT_TAB_LABELS, ADMIN_SETTINGS_TAB_LABELS, openWorkspace } from "@/lib/routes";

export interface Crumb {
  label: string;
  href: string;
}

const SEGMENT_LABELS: Record<string, string> = {
  dashboard: "Dashboard",
  account: "Account",
  workspace: "Workspace",
  users: "Users",
  "audit-logs": "Audit logs",
  emails: "Emails",
  settings: "Settings",
  ...ACCOUNT_TAB_LABELS,
  ...ADMIN_SETTINGS_TAB_LABELS,
};

export function buildCrumbs(pathname: string, workspaceHref?: string): Crumb[] {
  const workspace = openWorkspace(pathname);
  const root = workspace?.root ?? /^\/(?:portal|admin)(?=\/|$)/.exec(pathname)?.[0] ?? "";
  const href = (workspace && workspaceHref) ?? root;
  if (workspace && root === pathname) return [{ label: "Dashboard", href }];

  const segments = pathname.slice(root.length).split("/").filter(Boolean);
  return segments.map((segment, i) => ({
    label: SEGMENT_LABELS[segment] ?? segment,
    href: `${href}/${segments.slice(0, i + 1).join("/")}`,
  }));
}
