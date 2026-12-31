import { createSerializer } from "nuqs/server";
import { adminUsersSearchParams } from "@/app/(app)/admin/users/search-params";
import { authPageHref } from "@/lib/auth/auth-page-href";
import type { EmailKey } from "@/lib/emails/email-templates";
import { DEFAULT_LEGAL_SLUG, LEGAL_PAGES, LEGAL_SLUGS, legalPath } from "@/lib/legal/legal-pages";
import { managesOrganization } from "@/lib/organizations/org-roles";
import {
  ACCOUNT_TAB_LABELS,
  ADMIN_ROUTES,
  ADMIN_SETTINGS_TAB_LABELS,
  APP_PEOPLE_TAB_LABELS,
  DEFAULT_APP_PEOPLE_TAB,
  DEFAULT_ORGANIZATION_PEOPLE_TAB,
  emailEditorPath,
  invitationPath,
  LEGAL_SUBTAB_PARAM,
  openOrganization,
  ORGANIZATION_PEOPLE_TAB_LABELS,
  organizationPageOf,
  organizationRoot,
  PEOPLE_TAB_PARAM,
  PORTAL_ROUTES,
} from "@/lib/routes";
import { SIGNED_OUT, type TestUserChoice } from "./test-user-choice";
import { PENDING_INVITATION_CODE, TEST_ORGANIZATIONS, type TestUser } from "./test-users";

export interface ScreenInside {
  kind: "Tab" | "Dialog" | "State";
  label: string;
  path: string;
}

export interface Screen {
  route: string;
  area: "Admin" | "Portal" | "Public";
  label: string;
  path: string;
  inside: ScreenInside[];
}

interface ScreenRow extends Pick<Screen, "route" | "area" | "label"> {
  pathFor: (choice: TestUserChoice) => string | null;
  inside?: (root: string) => ScreenInside[];
  insideIsForManagers?: true;
}

const hasSession = (choice: TestUserChoice): choice is TestUser =>
  choice !== SIGNED_OUT && !choice.isDeactivated;

const firstMembership = (choice: TestUserChoice) =>
  hasSession(choice) ? choice.memberships[0] : undefined;

function membershipAt(choice: TestUserChoice, pathname: string) {
  if (!hasSession(choice)) return undefined;
  const publicId = openOrganization(pathname)?.publicId;
  return choice.memberships.find(
    ({ organization }) => TEST_ORGANIZATIONS[organization].publicId === publicId,
  );
}

const forEveryone = (path: string) => () => path;
const withoutSession = (path: string) => (choice: TestUserChoice) =>
  hasSession(choice) ? null : path;
const withSession = (path: string) => (choice: TestUserChoice) =>
  hasSession(choice) ? path : null;
const forAppAdmin = (path: string) => (choice: TestUserChoice) =>
  hasSession(choice) && choice.role === "Admin" ? path : null;
const inOrganization = (pathIn: (root: string) => string) => (choice: TestUserChoice) => {
  const membership = firstMembership(choice);
  if (!membership) return null;
  return pathIn(organizationRoot(TEST_ORGANIZATIONS[membership.organization].publicId));
};
const throughInvitation = (choice: TestUserChoice) =>
  !hasSession(choice) || choice.invitation ? invitationPath(PENDING_INVITATION_CODE) : null;

const tab = (label: string, path: string): ScreenInside => ({ kind: "Tab", label, path });

const routeTabs = (labels: Record<string, string>) => (root: string) =>
  Object.entries(labels).map(([value, label]) => tab(label, `${root}/${value}`));

function queryTabs(param: string, labels: Record<string, string>, valueWithoutParam: string) {
  return (path: string) =>
    Object.entries(labels)
      .filter(([value]) => value !== valueWithoutParam)
      .map(([value, label]) => tab(label, `${path}?${param}=${value}`));
}

const LEGAL_LABELS = Object.fromEntries(LEGAL_SLUGS.map((slug) => [slug, LEGAL_PAGES[slug].title]));
const settingsTabs = routeTabs(ADMIN_SETTINGS_TAB_LABELS);
const legalSubtabs = queryTabs(LEGAL_SUBTAB_PARAM, LEGAL_LABELS, DEFAULT_LEGAL_SLUG);
const appPeopleTabs = queryTabs(PEOPLE_TAB_PARAM, APP_PEOPLE_TAB_LABELS, DEFAULT_APP_PEOPLE_TAB);
const usersWith = createSerializer(adminUsersSearchParams);
const EDITED_EMAIL = "confirm_email" satisfies EmailKey;

const SCREENS: readonly ScreenRow[] = [
  {
    route: "/admin/dashboard",
    area: "Admin",
    label: "Dashboard",
    pathFor: forAppAdmin(ADMIN_ROUTES.dashboard),
  },
  {
    route: "/admin/users",
    area: "Admin",
    label: "Users",
    pathFor: forAppAdmin(ADMIN_ROUTES.users),
    inside: (path) => [
      ...appPeopleTabs(path),
      {
        kind: "State",
        label: "Deactivated users",
        path: usersWith(path, { status: "deactivated" }),
      },
    ],
  },
  {
    route: "/admin/audit-logs",
    area: "Admin",
    label: "Audit logs",
    pathFor: forAppAdmin(ADMIN_ROUTES.auditLogs),
  },
  {
    route: "/admin/emails",
    area: "Admin",
    label: "Emails",
    pathFor: forAppAdmin(ADMIN_ROUTES.emails),
  },
  {
    route: "/admin/emails/[key]",
    area: "Admin",
    label: "Email editor",
    pathFor: forAppAdmin(emailEditorPath(EDITED_EMAIL)),
  },
  {
    route: "/admin/settings/[[...tab]]",
    area: "Admin",
    label: "Settings",
    pathFor: forAppAdmin(ADMIN_ROUTES.settings),
    inside: (root) => [...settingsTabs(root), ...legalSubtabs(`${root}/legal`)],
  },
  {
    route: "/admin/account/[[...tab]]",
    area: "Admin",
    label: "Account",
    pathFor: forAppAdmin(ADMIN_ROUTES.account),
    inside: routeTabs(ACCOUNT_TAB_LABELS),
  },
  {
    route: "/portal/o/[organizationId]",
    area: "Portal",
    label: "Dashboard",
    pathFor: inOrganization((root) => root),
  },
  {
    route: "/portal/o/[organizationId]/organization",
    area: "Portal",
    label: "Organization",
    pathFor: inOrganization(organizationPageOf),
    inside: queryTabs(
      PEOPLE_TAB_PARAM,
      ORGANIZATION_PEOPLE_TAB_LABELS,
      DEFAULT_ORGANIZATION_PEOPLE_TAB,
    ),
    insideIsForManagers: true,
  },
  {
    route: "/portal/account/[[...tab]]",
    area: "Portal",
    label: "Account",
    pathFor: withSession(PORTAL_ROUTES.account),
    inside: routeTabs(ACCOUNT_TAB_LABELS),
  },
  { route: "/", area: "Public", label: "Landing", pathFor: forEveryone("/") },
  {
    route: "/login",
    area: "Public",
    label: "Login",
    pathFor: withoutSession("/login"),
    inside: () => [
      {
        kind: "State",
        label: "Account deactivated",
        path: authPageHref("/login", null, "deactivated"),
      },
    ],
  },
  { route: "/sign-up", area: "Public", label: "Sign up", pathFor: forEveryone("/sign-up") },
  {
    route: "/forgot-password",
    area: "Public",
    label: "Forgot password",
    pathFor: forEveryone("/forgot-password"),
  },
  { route: "/invitation", area: "Public", label: "Invitation", pathFor: throughInvitation },
  {
    route: "/legal/[slug]",
    area: "Public",
    label: "Legal page",
    pathFor: forEveryone(legalPath(DEFAULT_LEGAL_SLUG)),
    inside: () => LEGAL_SLUGS.map((slug) => tab(LEGAL_PAGES[slug].title, legalPath(slug))),
  },
  { route: "/error", area: "Public", label: "Error", pathFor: forEveryone("/error") },
];

function hasWords(text: string, search: string): boolean {
  const written = text.toLowerCase();
  return search
    .toLowerCase()
    .split(/\s+/)
    .every((word) => written.includes(word));
}

function onlyWhatMatches(screen: Screen, search: string): Screen[] {
  const page = `${screen.area} ${screen.label} ${screen.path}`;
  if (hasWords(page, search)) return [screen];
  const inside = screen.inside.filter(({ kind, label }) =>
    hasWords(`${page} ${kind} ${label}`, search),
  );
  return inside.length > 0 ? [{ ...screen, inside }] : [];
}

function insideFor(choice: TestUserChoice, row: ScreenRow, root: string): ScreenInside[] {
  const membership = membershipAt(choice, root);
  const isManager = membership !== undefined && managesOrganization(membership.orgRole);
  return row.insideIsForManagers && !isManager ? [] : (row.inside?.(root) ?? []);
}

export function screensFor(choice: TestUserChoice, search = ""): Screen[] {
  return SCREENS.flatMap((row) => {
    const { route, area, label } = row;
    const path = row.pathFor(choice);
    if (path === null) return [];
    return onlyWhatMatches(
      { route, area, label, path, inside: insideFor(choice, row, path) },
      search,
    );
  });
}

function rootInside(route: string, pathname: string): string | undefined {
  const [, page, optionalRest = ""] = /^(.*?)(\/\[\[\.{3}[^/]+\]\])?$/.exec(route) ?? [];
  const pattern = page?.replace(/\[\.{3}[^/]+\]/g, ".+").replace(/\[[^/]+\]/g, "[^/]+");
  return new RegExp(`^(${pattern})${optionalRest && "(?:/.+)?"}$`).exec(pathname)?.[1];
}

function rowAt(pathname: string) {
  for (const row of SCREENS) {
    const root = rootInside(row.route, pathname);
    if (root !== undefined) return { row, root };
  }
  return undefined;
}

const parse = (address: string) => new URL(address, "http://localhost");

function insideAt({ pathname, searchParams }: URL, inside: ScreenInside[]) {
  return inside
    .map((item) => ({ item, wanted: parse(item.path) }))
    .filter(
      ({ wanted }) =>
        wanted.pathname === pathname &&
        [...wanted.searchParams].every(([name, value]) => searchParams.get(name) === value),
    )
    .sort((one, other) => other.wanted.searchParams.size - one.wanted.searchParams.size)[0]?.item;
}

export interface OpenScreen {
  route: string;
  label: string;
  inside?: ScreenInside;
}

export function screenAt(address: string): OpenScreen | undefined {
  const url = parse(address);
  const found = rowAt(url.pathname);
  if (!found) return undefined;
  const { route, label, inside } = found.row;
  const open = insideAt(url, inside?.(found.root) ?? []);
  return { route, label: open?.label ?? label, inside: open };
}

export function mayOpen(choice: TestUserChoice, address: string): boolean | undefined {
  const url = parse(address);
  const found = rowAt(url.pathname);
  if (!found) return undefined;
  const { row, root } = found;
  if (!openOrganization(url.pathname)) return row.pathFor(choice) !== null;
  const isInside = insideAt(url, row.inside?.(root) ?? []) !== undefined;
  return (
    membershipAt(choice, url.pathname) !== undefined &&
    (!isInside || insideFor(choice, row, root).length > 0)
  );
}
