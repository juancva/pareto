import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  click,
  clickOption,
  close,
  evalJs,
  fill,
  newTab,
  open,
  press,
  setViewport,
  switchTab,
  waitForSelector,
  waitForText,
  waitForUrlContains,
} from "./auth/helpers/agent-browser";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "../utils/suite-address";

const RUN = requireSuiteEnv("E2E");
const APP_URL = suiteAddress("APP_URL");
const TEST_TIMEOUT_MS = 90_000;
const PAGE = "/portal/account/security";
const TOOLBAR = "button[aria-haspopup=dialog].fixed";
const PANEL = '[role=dialog][aria-label="Dev toolbar"]';

const rowOf = (text: string) => `${PANEL} button[title="${text}"]`;
const RACHEL = rowOf("admin@example.test");
const ANDREW = rowOf("owner@example.test");
const MAYA = rowOf("member@example.test");
const MARCUS = rowOf("owner-empty@example.test");
const SOFIA = rowOf("invited@example.test");
const ETHAN = rowOf("deactivated@example.test");
const USERS = `${PANEL} section:first-of-type`;
const SCREENS = `${PANEL} section:last-of-type`;
const SEARCH = `${USERS} input`;
const SCREEN_SEARCH = `${SCREENS} input`;
const ROLE_FILTER = `${PANEL} [role=combobox]`;
const SIGNED_OUT = `${USERS} li:last-child button`;
const STAY = `${SCREENS} div > ul > li > button`;
const NORTHWIND = "/portal/o/org_NorthwindSeed111";

const HOLD_THE_REDEMPTION = `{
  const realFetch = window.fetch;
  window.fetch = (address, options) =>
    String(address).includes("/auth/v1/verify")
      ? new Promise((_, reject) => {
          window.loseTheConnection = () => reject(new TypeError("Failed to fetch"));
        })
      : realFetch(address, options);
}`;

async function isDevServer(): Promise<boolean> {
  const { headers } = await fetch(`${APP_URL}/login`);
  return headers.get("content-security-policy")?.includes("'unsafe-eval'") ?? false;
}

const askToSignIn = () =>
  fetch(`${APP_URL}/api/test-user-sign-in`, {
    method: "POST",
    headers: { Origin: APP_URL, "Content-Type": "application/json" },
    body: JSON.stringify({ id: "owner" }),
  });

async function select(user: string) {
  await waitForSelector(TOOLBAR);
  await click(TOOLBAR);
  await click(user);
}

async function stayAs(user: string) {
  await select(user);
  await click(STAY);
}

async function openAs(user: string, address: string) {
  const screen = `${SCREENS} button[title="${address}"]`;
  await select(user);
  await evalJs(`document.querySelector('${screen}').scrollIntoView({ block: "center" })`);
  await click(screen);
}

const inPanel = (selector: string) =>
  evalJs(`[...document.querySelectorAll('${PANEL} ${selector}')].map((e) => e.innerText).join()`);

const namesInPanel = () =>
  inPanel("section:first-of-type li button > span:first-child > span:first-child > span");

const screensShown = () => inPanel("section:last-of-type li").then(oneLine);
const oneLine = (text: string) => text.replaceAll("\n", " ");
const focused = () => evalJs("document.activeElement.title || document.activeElement.ariaLabel");

const expectPageOf = (email: string) =>
  expect
    .poll(() => evalJs("document.querySelector('main')?.innerText ?? ''"), { timeout: 20_000 })
    .toContain(`Current address: ${email}`);

const onDevServer = RUN && (await isDevServer());

describe.skipIf(!RUN || onDevServer)("dev toolbar on a production build", () => {
  afterEach(() => close());

  it("does not exist, and its route answers 404", async () => {
    await open(`${APP_URL}/login`);
    await waitForSelector("input[name=email]");
    await waitForUrlContains("/login");
    expect(await evalJs(`document.querySelectorAll('${TOOLBAR}').length`)).toBe("0");
    expect((await askToSignIn()).status).toBe(404);
  });
});

describe.skipIf(!onDevServer)("dev toolbar on a local copy", () => {
  beforeEach(async () => {
    await setViewport(1280, 800);
    await open(`${APP_URL}${PAGE}`);
    await waitForUrlContains("/login?return-url=");
  });
  afterEach(() => close());

  it(
    "opens a screen of a member from an admin page, and the other tab forgets the App Admin",
    async () => {
      await openAs(RACHEL, "/portal/account");
      await waitForUrlContains("/portal/account/profile");
      await newTab(`${APP_URL}/admin/users`);
      await waitForText("Manage user accounts");
      await waitForSelector(TOOLBAR);

      await openAs(MAYA, NORTHWIND);
      await waitForUrlContains(NORTHWIND);
      await waitForText("Maya");

      await switchTab("t1");
      await waitForText("member@example.test");
      expect(await evalJs("document.body.innerText")).not.toMatch(/Rachel|admin@example\.test/);
      expect(await evalJs("location.pathname")).toBe("/portal/account/profile");
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "stays on the page as another user, also when that user may not open it",
    async () => {
      await stayAs(ANDREW);
      await waitForUrlContains(PAGE);
      await expectPageOf("owner@example.test");

      await select(MAYA);
      expect(await inPanel("section:last-of-type div > ul > li > button")).toBe("Stay on Security");
      await click(STAY);
      await expectPageOf("member@example.test");
      expect(await evalJs("location.pathname")).toBe(PAGE);

      await openAs(RACHEL, "/admin/users");
      await waitForText("Manage user accounts");
      await select(MAYA);
      expect(oneLine(await inPanel("section:last-of-type div > ul > li > button"))).toBe(
        "Stay on Users No access",
      );
      await click(STAY);
      await waitForUrlContains(NORTHWIND);
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "lists the screens of the selected user closed, and search opens the page with the match",
    async () => {
      await openAs(RACHEL, "/admin/users");
      await waitForUrlContains("/admin/users");
      await waitForSelector(TOOLBAR);
      await click(TOOLBAR);
      expect(await inPanel("section:last-of-type p")).toBe("Rachel’s screens,Admin,Portal,Public");
      expect(await inPanel("[role=tab]")).toBe("All,Admin,Portal,Public");
      expect(await inPanel("ul[aria-label^=Inside]")).toBe("");
      expect(
        await evalJs(`document.querySelector('${SCREENS} [aria-current=page]').innerText`),
      ).toBe("Users");

      await fill(SCREEN_SEARCH, "privacy");
      expect(await screensShown()).toContain("Settings Privacy policy Tab");
      expect(await screensShown()).toContain("Legal page Privacy policy Tab");
      await click(`${SCREENS} button[title="/admin/settings/legal?subtab=privacy"]`);
      await waitForUrlContains("/admin/settings/legal?subtab=privacy");

      await select(MAYA);
      expect(await inPanel("section:last-of-type p")).toBe("Maya’s screens,Portal,Public");
      expect(await inPanel("[role=tab]")).toBe("All,Portal,Public");
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "keeps the session and says why when the sign-in fails",
    async () => {
      await stayAs(ANDREW);
      await expectPageOf("owner@example.test");
      await evalJs(HOLD_THE_REDEMPTION);

      await stayAs(MAYA);
      await waitForSelector(`${PANEL}[aria-busy=true]`);
      expect(
        await evalJs(`document.querySelectorAll('${PANEL} section button:enabled').length`),
      ).toBe("0");
      await evalJs("window.loseTheConnection()");
      await waitForSelector(`${PANEL} [role=alert]`);
      expect(await evalJs(`document.querySelector('${PANEL} [role=alert]').innerText`)).toBe(
        "Network error. Check your connection and try again.",
      );
      expect(await evalJs(`document.querySelector('${ANDREW}').ariaCurrent`)).toBe("true");

      await open(`${APP_URL}${PAGE}`);
      await expectPageOf("owner@example.test");
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "finds a user by name or email together with the role, the preferred ones first",
    async () => {
      await waitForSelector(TOOLBAR);
      await click(TOOLBAR);
      expect(await namesInPanel()).toBe(
        "Rachel Peterson,Andrew Philips,Maya Scott,Marcus Hill,Sofia Turner,Ethan Brooks",
      );
      expect(
        await evalJs(`document.querySelectorAll('${PANEL} [aria-label=Preferred]').length`),
      ).toBe("3");

      await fill(SEARCH, " sofia TURNER ");
      expect(await namesInPanel()).toBe("Sofia Turner");
      await fill(SEARCH, "owner");
      expect(await namesInPanel()).toBe("Andrew Philips,Marcus Hill");
      await fill(SEARCH, "hill");
      await click(ROLE_FILTER);
      await clickOption("Owner");
      expect(await namesInPanel()).toBe("Marcus Hill");
      await click(ROLE_FILTER);
      await clickOption("Member");
      expect(await inPanel("section:first-of-type li")).toBe("No user with that name.");
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "refuses the deactivated user with the words of the app, and keeps the session",
    async () => {
      await stayAs(MARCUS);
      await expectPageOf("owner-empty@example.test");

      await openAs(ETHAN, "/legal/terms");
      await waitForText("Your account has been deactivated.");
      expect(await evalJs(`document.querySelector('${MARCUS}').ariaCurrent`)).toBe("true");

      await open(`${APP_URL}${PAGE}`);
      await expectPageOf("owner-empty@example.test");
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "shows the pending invitation to the user who has one",
    async () => {
      await stayAs(ANDREW);
      await expectPageOf("owner@example.test");

      await openAs(SOFIA, "/invitation?token=invitation-of-sofia-turner");
      await waitForText("Join Northwind");
      await waitForText("You are logged in as invited@example.test.");
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "works with the keyboard alone, and signs out",
    async () => {
      await waitForSelector(TOOLBAR);
      await evalJs(`document.querySelector("${TOOLBAR}").focus()`);
      await press("Enter");
      await waitForSelector(PANEL);
      for (const key of "hill") await press(key);
      await press("ArrowDown");
      expect(await focused()).toBe("owner-empty@example.test");
      await press("ArrowUp");
      expect(await focused()).toBe("Find by name or email");
      await press("ArrowDown");
      await press("Enter");

      await evalJs(`document.querySelector('${SCREEN_SEARCH}').focus()`);
      for (const key of "security") await press(key);
      await press("ArrowDown");
      expect(await focused()).toBe("/portal/account");
      await press("ArrowDown");
      expect(await focused()).toBe(PAGE);
      await press("Enter");
      await expectPageOf("owner-empty@example.test");

      await stayAs(SIGNED_OUT);
      await waitForUrlContains("/login");
      await waitForText("Signed out");
    },
    TEST_TIMEOUT_MS,
  );
});
