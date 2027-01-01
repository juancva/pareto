// @vitest-environment node

import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  expectedOf,
  firstScreenOf,
  isRefused,
  mayOpen,
  screenAt,
  screensFor,
  whoMayOpen,
} from "@/lib/dev-toolbar/screens";
import { SIGNED_OUT } from "@/lib/dev-toolbar/test-user-choice";
import { PENDING_INVITATION_CODE, TEST_USERS } from "@/lib/dev-toolbar/test-users";

const LIST = "SCREENS in apps/web/lib/dev-toolbar/screens.ts";
const LEFT_OUT = "PAGES_LEFT_OUT in apps/web/tests/unit/dev-toolbar/screens.test.ts";

const PAGES_LEFT_OUT: Record<string, string> = {
  "/[...not-found]": "it answers every address without a page",
  "/admin": "it only redirects to the dashboard",
  "/confirm": "it needs the token of an email",
  "/legal": "it only redirects to the terms",
  "/logout": "it ends the session as soon as it opens",
  "/portal": "it redirects to a workspace, and creates one for a person who never had any",
  "/welcome": "it sends away everyone who has a name, and every test user has one",
  "/update-password": "it needs the session that the link of an email opens",
};

const routeOf = (file: string) =>
  `/${file
    .split("/")
    .slice(0, -1)
    .filter((folder) => !/^\([^.)]+\)$/.test(folder))
    .join("/")}`;

const files = readdirSync(join(__dirname, "../../../app"), { recursive: true, encoding: "utf8" });
const pages = new Map(
  files
    .filter((file) => /(^|\/)page\.[jt]sx?$/.test(file))
    .map((file) => [routeOf(file), `apps/web/app/${file}`]),
);
const listed = new Set(screensFor(SIGNED_OUT).map(({ route }) => route));

it("lists every page of the app", () => {
  const missing = [...pages].filter(([route]) => !listed.has(route) && !(route in PAGES_LEFT_OUT));
  expect(
    missing.map(
      ([route, file]) =>
        `${file} is not in the Dev Toolbar. Add a row with route: "${route}" to ${LIST}, for a test user that may open it. If nobody can open it by its address, add "${route}" to ${LEFT_OUT}, with the reason.`,
    ),
  ).toEqual([]);
});

it("lists no page that is gone", () => {
  const goneFrom = (routes: Iterable<string>, list: string) =>
    [...routes]
      .filter((route) => !pages.has(route))
      .map((route) => `No page.tsx answers "${route}". Delete its row from ${list}.`);
  expect([
    ...goneFrom(listed, LIST),
    ...goneFrom(Object.keys(PAGES_LEFT_OUT), `${LEFT_OUT}`),
  ]).toEqual([]);
});

it("leaves out no page that it also lists", () => {
  expect(Object.keys(PAGES_LEFT_OUT).filter((route) => listed.has(route))).toEqual([]);
});

const user = (id: string) => TEST_USERS.find((testUser) => testUser.id === id)!;
const RACHEL = user("admin");
const ANDREW = user("owner");
const MAYA = user("member");
const MARCUS = user("owner-empty");
const SOFIA = user("invited");
const ETHAN = user("deactivated");
const NORTHWIND = "/portal/w/ws_NorthwindSeed111";
const ACME = "/portal/w/ws_AcmeSeed11111111";

const namesFor = (choice: Parameters<typeof screensFor>[0], search?: string) =>
  screensFor(choice, { search })
    .filter(({ isLocked }) => !isLocked)
    .map(({ area, label }) => `${area}: ${label}`);
const lockedFor = (choice: Parameters<typeof screensFor>[0]) =>
  screensFor(choice)
    .filter(({ isLocked }) => isLocked)
    .map(({ area, label, path }) => `${area}: ${label} ${path}`);
const pathOf = (choice: Parameters<typeof screensFor>[0], label: string) =>
  screensFor(choice).find((screen) => screen.label === label && !screen.isLocked)?.path;
const insideOf = (choice: Parameters<typeof screensFor>[0], label: string, search?: string) =>
  screensFor(choice, { search })
    .find((screen) => screen.label === label)
    ?.inside.filter(({ isLocked }) => !isLocked)
    .map((item) => `${item.kind}: ${item.label} ${item.path}`);

describe("the screens that a user may open", () => {
  it("opens the pages of a member in the first workspace of that member", () => {
    expect(namesFor(MAYA)).toEqual([
      "Portal: Dashboard",
      "Portal: Workspace",
      "Portal: Account",
      "Public: Landing",
      "Public: Sign up",
      "Public: Forgot password",
      "Public: Legal page",
      "Public: Error",
    ]);
    expect(pathOf(MAYA, "Dashboard")).toBe(NORTHWIND);
    expect(pathOf(MARCUS, "Workspace")).toBe("/portal/w/ws_JuniperSeed11111/workspace");
  });

  it("adds the administration only for the App Admin", () => {
    expect(namesFor(RACHEL).filter((name) => name.startsWith("Admin"))).toEqual([
      "Admin: Dashboard",
      "Admin: Users",
      "Admin: Audit logs",
      "Admin: Emails",
      "Admin: Email editor",
      "Admin: Settings",
      "Admin: Account",
    ]);
  });

  it("takes the invited user to the invitation, and to no page that would end the case", () => {
    expect(namesFor(SOFIA)).toContain("Public: Invitation");
    expect(pathOf(SOFIA, "Invitation")).toBe(`/invitation?token=${PENDING_INVITATION_CODE}`);
    expect(namesFor(SOFIA).filter((name) => name.startsWith("Portal"))).toEqual([
      "Portal: Account",
    ]);
  });

  it("offers a deactivated user what a person without a session may open", () => {
    expect(namesFor(SIGNED_OUT)).toEqual([
      "Public: Landing",
      "Public: Login",
      "Public: Sign up",
      "Public: Forgot password",
      "Public: Invitation",
      "Public: Legal page",
      "Public: Error",
    ]);
    expect(namesFor(ETHAN)).toEqual(namesFor(SIGNED_OUT));
  });

  it("lists with a lock the pages that a user may not open, at an address that exists", () => {
    expect(lockedFor(MAYA)).toEqual([
      "Admin: Dashboard /admin/dashboard",
      "Admin: Users /admin/users",
      "Admin: Audit logs /admin/audit-logs",
      "Admin: Emails /admin/emails",
      "Admin: Email editor /admin/emails/confirm_email",
      "Admin: Settings /admin/settings",
      "Admin: Account /admin/account",
      "Public: Login /login",
      `Public: Invitation /invitation?token=${PENDING_INVITATION_CODE}`,
    ]);
    expect(lockedFor(SOFIA)).toContain(`Portal: Dashboard ${NORTHWIND}`);
    expect(lockedFor(RACHEL)).toEqual([
      "Public: Login /login",
      `Public: Invitation /invitation?token=${PENDING_INVITATION_CODE}`,
    ]);
  });

  it("puts tabs and states inside their page, with their own address", () => {
    expect(insideOf(RACHEL, "Settings")).toEqual([
      "Tab: General /admin/settings/general",
      "Tab: Legal /admin/settings/legal",
      "Tab: Privacy policy /admin/settings/legal?subtab=privacy",
    ]);
    expect(insideOf(RACHEL, "Users")).toEqual([
      "Tab: Pending invitations /admin/users?people=pending",
      "State: Deactivated users /admin/users?status=deactivated",
    ]);
    expect(insideOf(SIGNED_OUT, "Login")).toEqual([
      "State: Account deactivated /login?reason=deactivated",
    ]);
  });

  it("offers the pending invitations only to a person who manages the workspace", () => {
    expect(insideOf(ANDREW, "Workspace")).toEqual([
      `Tab: Pending invitations ${ACME}/workspace?people=pending`,
    ]);
    expect(insideOf(MAYA, "Workspace")).toEqual([]);
  });

  it.each([SIGNED_OUT, ...TEST_USERS])("gives addresses that belong to their page", (choice) => {
    for (const { route, path, inside } of screensFor(choice)) {
      expect(screenAt(path)?.route, path).toBe(route);
      for (const { kind, label, path: address } of inside) {
        expect(screenAt(address), address).toMatchObject({ route, inside: { kind, label } });
      }
    }
  });
});

describe("search", () => {
  it("crosses the areas and finds what is inside a page", () => {
    expect(namesFor(RACHEL, " SECURITY ")).toEqual(["Admin: Account", "Portal: Account"]);
    expect(insideOf(RACHEL, "Account", "security")).toEqual([
      "Tab: Security /admin/account/security",
    ]);
  });

  it("needs every word, and keeps the whole page when the page itself matches", () => {
    expect(namesFor(RACHEL, "portal account")).toEqual(["Portal: Account"]);
    expect(insideOf(RACHEL, "Settings", "settings")).toHaveLength(3);
    expect(namesFor(RACHEL, "nothing like this")).toEqual([]);
  });

  it("does not look in the query of the page where the person is", () => {
    const address = "/login?return-url=%2Fportal%2Faccount%2Fsecurity";
    const found = screensFor(MARCUS, { search: "security", address });
    expect(found.map(({ label }) => label)).toEqual(["Account", "Account"]);
  });

  it("finds a screen that the user may not open, with its lock", () => {
    expect(screensFor(MAYA, { search: "audit" })).toMatchObject([
      { label: "Audit logs", isLocked: true },
    ]);
  });
});

describe("the page where the person is", () => {
  const hereFor = (choice: Parameters<typeof screensFor>[0], address: string) =>
    screensFor(choice, { address }).flatMap(({ inside, ...screen }) =>
      [screen, ...inside]
        .filter(({ isHere }) => isHere)
        .map(({ label, path, isLocked }) => ({ label, path, isLocked })),
    );

  it.each([
    [MAYA, "/admin/users?page=2", { label: "Users", isLocked: true }],
    [RACHEL, "/admin/users?page=2", { label: "Users", isLocked: false }],
    [MAYA, "/admin/settings/legal", { label: "Legal", isLocked: true }],
    [MAYA, `${ACME}/workspace`, { label: "Workspace", isLocked: false }],
    [
      MAYA,
      `${NORTHWIND}/workspace?people=pending`,
      { label: "Pending invitations", isLocked: true },
    ],
    [MAYA, "/admin/emails/welcome", { label: "Email editor", isLocked: true }],
  ])("for %o at %s keeps the address", (choice, address, item) => {
    expect(hereFor(choice, address)).toEqual([{ ...item, path: address }]);
  });

  it("keeps the page of the user beside the same page of a workspace that refuses", () => {
    const dashboards = screensFor(ANDREW, { address: NORTHWIND }).filter(
      ({ area, label }) => area === "Portal" && label === "Dashboard",
    );
    expect(dashboards).toMatchObject([
      { path: NORTHWIND, workspace: "Northwind", isHere: true, isLocked: true },
      { path: ACME, workspace: "Acme", isHere: false, isLocked: false },
    ]);
  });
});

describe("the screen at an address", () => {
  it.each([
    ["/", "Landing"],
    [`${ACME}/workspace`, "Workspace"],
    ["/portal/account", "Account"],
    ["/portal/account/security", "Security"],
    ["/admin/emails", "Emails"],
    ["/admin/emails/welcome", "Email editor"],
    ["/admin/users?page=2", "Users"],
    ["/admin/users?page=2&people=pending", "Pending invitations"],
    ["/admin/settings/legal", "Legal"],
    ["/admin/settings/legal?subtab=privacy", "Privacy policy"],
    ["/legal/privacy", "Privacy policy"],
    ["/invitation?token=another", "Invitation"],
  ])("%s is %s", (address, label) => {
    expect(screenAt(address)?.label).toBe(label);
  });

  it("knows its area, because two areas have a Dashboard", () => {
    expect(screenAt("/admin/dashboard")).toMatchObject({ area: "Admin", label: "Dashboard" });
    expect(screenAt(ACME)).toMatchObject({ area: "Portal", label: "Dashboard" });
  });

  it.each(["/nothing-here", "/admin/nothing-here", "/portal", "/logout", "/admin/emails/a/b"])(
    "%s is not in the list",
    (address) => {
      expect(screenAt(address)).toBeUndefined();
      expect(mayOpen(MAYA, address)).toBeUndefined();
    },
  );
});

describe("whether a user may open an address", () => {
  it.each([
    [RACHEL, "/admin/users?people=pending", true],
    [MAYA, "/admin/users?people=pending", false],
    [MAYA, `${ACME}/workspace`, true],
    [MAYA, `${NORTHWIND}/workspace`, true],
    [MAYA, `${NORTHWIND}/workspace?people=pending`, false],
    [MAYA, `${ACME}/workspace?people=pending`, true],
    [ANDREW, NORTHWIND, false],
    [SOFIA, NORTHWIND, false],
    [SOFIA, `/invitation?token=${PENDING_INVITATION_CODE}`, true],
    [RACHEL, `/invitation?token=${PENDING_INVITATION_CODE}`, false],
    [RACHEL, "/login", false],
    [RACHEL, "/login?reason=deactivated", true],
    [RACHEL, "/login?reason=session-ended&return-url=%2Fportal", true],
    [MAYA, "/invitation?token=another", undefined],
    [ETHAN, "/portal/account/security", false],
    [SIGNED_OUT, "/portal/account/security", false],
    [SIGNED_OUT, "/legal/terms", true],
  ])("%o at %s: %s", (choice, address, expected) => {
    expect(mayOpen(choice, address)).toBe(expected);
  });
});

describe("changing the user on the page that is open", () => {
  it.each([
    [RACHEL, "/login?return-url=%2Fportal", false],
    [ETHAN, "/login", true],
    [ETHAN, "/legal/terms", true],
    [MAYA, "/portal/account/security", false],
    [MAYA, "/admin/users", true],
    [MAYA, "/a-page-that-is-not-in-the-list", false],
    [SIGNED_OUT, "/admin/users", true],
  ])("%o at %s is refused: %s", (choice, address, expected) => {
    expect(isRefused(choice, address)).toBe(expected);
  });

  it.each([
    [RACHEL, "/admin/dashboard"],
    [MAYA, NORTHWIND],
    [SOFIA, "/portal/account"],
    [SIGNED_OUT, "/"],
    [ETHAN, undefined],
  ])("offers %o the screen %s instead", (choice, path) => {
    expect(firstScreenOf(choice)?.path).toBe(path);
  });
});

describe("a page that refuses", () => {
  it.each([
    ["/admin/users", RACHEL],
    [`${ACME}/workspace?people=pending`, ANDREW],
    [`/invitation?token=${PENDING_INVITATION_CODE}`, SOFIA],
    ["/login", SIGNED_OUT],
    ["/portal/w/ws_NobodyHere111111", undefined],
  ])("%s has a user who may open it", (address, expected) => {
    expect(whoMayOpen(address)).toBe(expected);
  });

  it.each([
    [MAYA, "/admin/users", "Maya has no access to Admin › Users. The app should refuse."],
    [MAYA, "/login", "With Maya logged in, the app should skip this page."],
    [
      MAYA,
      `${NORTHWIND}/workspace?people=pending`,
      "Maya has no access to Portal › Pending invitations. The app should hide this tab.",
    ],
    [
      ANDREW,
      `${NORTHWIND}/workspace?people=pending`,
      "Andrew has no access to Portal › Pending invitations. The app should refuse.",
    ],
    [
      ETHAN,
      "/legal/terms",
      "The account of Ethan is deactivated. The app should refuse the login.",
    ],
    [SIGNED_OUT, "/admin/users", "Nobody is logged in. The app should ask to log in."],
  ])("for %o at %s says what the app should do", (choice, address, expected) => {
    expect(expectedOf(choice, address)).toBe(expected);
  });
});
