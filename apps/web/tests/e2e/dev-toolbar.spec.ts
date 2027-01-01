import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  click,
  clickButton,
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
  waitUntilStill,
} from "./auth/helpers/agent-browser";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "../utils/suite-address";

const RUN = requireSuiteEnv("E2E");
const APP_URL = suiteAddress("APP_URL");
const TEST_TIMEOUT_MS = 90_000;
const PAGE = "/portal/account/security";
const TOOLBAR = ".fixed > button[aria-haspopup=dialog]";
const SCREEN = `${TOOLBAR} + button`;
const DEVICES = ".fixed > button[aria-label=Devices]";
const PANEL = '[role=dialog]:is([aria-label="Test users"], [aria-label="Screens"])';

const rowOf = (text: string) => `${PANEL} button[title="${text}"]`;
const RACHEL = rowOf("admin@example.test");
const ANDREW = rowOf("owner@example.test");
const MAYA = rowOf("member@example.test");
const MARCUS = "owner-empty@example.test";
const SOFIA = "invited@example.test";
const ETHAN = "deactivated@example.test";
const SEARCH = `${PANEL} input`;
const ROLE_FILTER = `${PANEL} [role=combobox]`;
const AREA_FILTER = ROLE_FILTER;
const SIGNED_OUT = `${PANEL} section > div > ul:last-child > li > button`;
const AREA = `${PANEL} section > div > ul > li > button`;
const FOLDED_AREA = `${AREA}[aria-expanded=false]`;
const EXPLAINED = `${PANEL} button[title][aria-expanded=true]`;
const TRY = `${EXPLAINED} + div button:first-child`;
const INSTEAD = `${EXPLAINED} + div button:last-child`;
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

const LIST_THE_REQUESTS = `{
  const realFetch = window.fetch;
  window.requested = [];
  window.fetch = (address, options) => {
    window.requested.push(String(address));
    return realFetch(address, options);
  };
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

async function openPanel(button = TOOLBAR) {
  await waitForSelector(button);
  await click(button);
  await waitUntilStill(PANEL);
}

async function clickRow(row: string) {
  await waitForSelector(row);
  await evalJs(`document.querySelector('${row}').scrollIntoView({ block: "center" })`);
  await click(row);
}

async function select(user: string) {
  await openPanel();
  await clickRow(user);
}

async function selectOther(email: string) {
  await openPanel();
  await fill(SEARCH, email);
  await clickRow(rowOf(email));
}

const unfoldTheAreaOf = (row: string) =>
  evalJs(`(async () => {
    const areas = [...document.querySelectorAll('${FOLDED_AREA}')];
    for (const area of areas) {
      if (document.querySelector('${row}')) break;
      area.click();
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  })()`);

async function openScreen(address: string) {
  const screen = rowOf(address);
  await openPanel(SCREEN);
  await unfoldTheAreaOf(screen);
  await clickRow(screen);
}

const waitForTheNextPage = () =>
  expect
    .poll(() => evalJs("String(window.isThePageBefore)"), { timeout: 20_000 })
    .toBe("undefined");

async function openAs(user: string, address: string) {
  await evalJs("window.isThePageBefore = true");
  await select(user);
  await waitForTheNextPage();
  await openScreen(address);
}

async function openSignedOut() {
  await setViewport(1280, 800);
  await open(`${APP_URL}${PAGE}`);
  await waitForUrlContains("/login?return-url=");
  await evalJs("window.willReloadAfterSignIn = true");
}

const TEXT_OF_THE_RELOADED_PAGE =
  "window.willReloadAfterSignIn ? '' : (document.querySelector('main')?.innerText ?? '')";

const inPanel = (selector: string) =>
  evalJs(`[...document.querySelectorAll('${PANEL} ${selector}')].map((e) => e.innerText).join()`);

const namesInPanel = () =>
  inPanel("section li button > span:first-child > span:first-child > span");

const screensShown = () => inPanel("section li").then(oneLine);
const explained = () =>
  inPanel("button[title][aria-expanded=true], button[title][aria-expanded=true] + div").then(
    oneLine,
  );
const oneLine = (text: string) => text.replaceAll("\n", " ");
const labelOfTheToolbar = () =>
  evalJs(`[...document.querySelectorAll('${TOOLBAR}')].map((e) => e.innerText).join(" ")`).then(
    oneLine,
  );
const focused = () => evalJs("document.activeElement.title || document.activeElement.ariaLabel");

const expectPageOf = (email: string) =>
  expect
    .poll(() => evalJs(TEXT_OF_THE_RELOADED_PAGE), { timeout: 20_000 })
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

const BAR = '[role=dialog][aria-label="Device view"]';
const FRAME = `${BAR} iframe`;
const LOADED_WITH_THE_TOOLBAR = ".tsqd-parent-container button";

const inFrame = (expression: string) =>
  evalJs(
    `(({ document, location }) => ${expression})(document.querySelector('${FRAME}').contentWindow)`,
  );

const deviceView = async (): Promise<unknown> =>
  JSON.parse(
    await evalJs(`(() => {
      const valueOf = (label) => document.querySelector(\`${BAR} [aria-label="\${label}"]\`);
      const frame = document.querySelector('${FRAME}');
      return JSON.stringify({
        device: valueOf("Device").innerText.trim(),
        width: frame.contentWindow.innerWidth,
        height: frame.contentWindow.innerHeight,
        zoom: Math.round((frame.getBoundingClientRect().width / frame.offsetWidth) * 100),
      }) + " ";
    })()`),
  );

const expectView = (view: { device: string; width: number; height: number; zoom?: number }) =>
  expect.poll(deviceView).toMatchObject(view);

async function type(label: string, text: string) {
  await fill(`${BAR} input[aria-label="${label}"]`, text);
  await press("Enter");
}

async function choosePreset(select: string, option: string) {
  await click(`${BAR} [role=combobox][aria-label="${select}"]`);
  await clickOption(option);
}

describe.skipIf(!onDevServer)("devices of the dev toolbar on a local copy", () => {
  beforeEach(async () => {
    await openSignedOut();
    await select(MAYA);
    await expectPageOf("member@example.test");
    await waitForSelector(DEVICES);
    await click(DEVICES);
    await waitForSelector(FRAME);
    await waitUntilStill(BAR);
  });
  afterEach(() => close());

  it(
    "shows the page with its session, without the toolbar, and gives the focus back",
    async () => {
      await expect
        .poll(() => inFrame("document.querySelector('main')?.innerText ?? ''"), { timeout: 20_000 })
        .toContain("Current address: member@example.test");
      expect(await inFrame("location.pathname")).toBe(PAGE);
      await expect
        .poll(() => inFrame(`document.querySelector('${LOADED_WITH_THE_TOOLBAR}') !== null`))
        .toBe("true");
      expect(await inFrame(`document.querySelectorAll('${TOOLBAR}').length`)).toBe("0");
      expect(await evalJs("document.activeElement.ariaLabel")).toBe("Phone");

      await press("Escape");
      await expect.poll(() => evalJs(`document.querySelectorAll('${FRAME}').length`)).toBe("0");
      await expect.poll(() => evalJs(`document.activeElement.matches('${DEVICES}')`)).toBe("true");
      expect(await evalJs("location.pathname")).toBe(PAGE);
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "changes the zoom and not the size, then takes the size of a device or the one that is typed",
    async () => {
      const phone = { device: "iPhone 18 Pro", width: 402, height: 874 };
      await expectView(phone);
      await type("Zoom", "63");
      await expectView({ ...phone, zoom: 63 });
      await type("Zoom", "9");
      await expectView({ ...phone, zoom: 10 });
      await type("Zoom", "201");
      await expectView({ ...phone, zoom: 200 });
      await choosePreset("Zoom presets", "125%");
      await expectView({ ...phone, zoom: 125 });
      await choosePreset("Zoom presets", "Fit");
      await expect
        .poll(() =>
          evalJs(`document.querySelector('${FRAME}').getBoundingClientRect().bottom < innerHeight`),
        )
        .toBe("true");
      await clickButton("Tablet");
      await expectView({ device: "iPad", width: 820, height: 1180 });
      await clickButton("Rotate");
      await expectView({ device: "iPad", width: 1180, height: 820 });

      await type("Width", "239");
      await expectView({ device: "Custom", width: 240, height: 820 });
      await type("Height", "3841");
      await expectView({ device: "Custom", width: 240, height: 3840 });
      await type("Width", "wide");
      await expectView({ device: "Custom", width: 240, height: 3840 });

      await choosePreset("Device", "Pixel 10 412 × 924");
      await expectView({ device: "Pixel 10", width: 412, height: 924 });
    },
    TEST_TIMEOUT_MS,
  );

  it.each(["Phone", "Tablet", "Desktop"])(
    "centers a %s in the window, clear of the controls, which do not move",
    async (kind) => {
      const leftOfTheKinds = () =>
        evalJs(
          `document.querySelector('${BAR} button[aria-label=Phone]').getBoundingClientRect().x`,
        );
      const before = await leftOfTheKinds();
      await clickButton(kind);
      await expect
        .poll(() =>
          evalJs(`(() => {
            const page = document.querySelector('${FRAME}').getBoundingClientRect();
            const controls = document.querySelector('${BAR} [aria-label="Zoom presets"]')
              .closest(".shadow-lg").getBoundingClientRect();
            const isCentered = Math.abs(page.x + page.width / 2 - innerWidth / 2) < 1;
            const isClear = page.x >= controls.right || page.y >= controls.bottom;
            return page.width > 0 && isCentered && isClear;
          })()`),
        )
        .toBe("true");
      expect(await leftOfTheKinds()).toBe(before);
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "keeps the toolbar and the size while the user and the screen change",
    async () => {
      await choosePreset("Device", "iPhone SE 375 × 667");
      await inFrame("document.querySelector('a[href=\"/portal/account/profile\"]').click()");
      await expect.poll(labelOfTheToolbar).toMatch(/Maya .*Portal › Profile/);

      await openPanel(SCREEN);
      expect(await inPanel("section > div > p")).toBe("Open a screen as Maya");
      await openPanel();
      expect(await inPanel("section > div > p")).toBe("Choose a user");
      await openPanel(SCREEN);
      expect(await inPanel("section > div > p")).toBe("Open a screen as Maya");
      await press("Escape");
      await expect.poll(() => evalJs(`document.querySelectorAll('${PANEL}').length`)).toBe("0");

      await openAs(RACHEL, "/admin/users");
      await waitForUrlContains("/admin/users");
      await expect.poll(labelOfTheToolbar, { timeout: 20_000 }).toMatch(/Rachel .*Admin › Users/);
      await expectView({ device: "iPhone SE", width: 375, height: 667 });
      await expect
        .poll(() => inFrame("document.querySelector('main')?.innerText ?? ''"), { timeout: 20_000 })
        .toContain("Manage user accounts");

      await clickButton("Close device view");
      await waitForText("Manage user accounts");
      await open(`${APP_URL}/admin/users`);
      await waitForSelector(TOOLBAR);
      expect(await evalJs(`document.querySelectorAll('${FRAME}').length`)).toBe("0");
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "changes nothing while the page in the device has unsaved changes",
    async () => {
      await inFrame(
        "document.defaultView.addEventListener('beforeunload', (e) => e.preventDefault())",
      );
      await select(RACHEL);
      await waitForSelector(`${PANEL} [role=alert]`);
      expect(await inPanel("[role=alert]")).toBe(
        "This page has unsaved changes. Save or discard them first.",
      );
      expect(await evalJs("location.pathname")).toBe(PAGE);
    },
    TEST_TIMEOUT_MS,
  );
});

describe.skipIf(!onDevServer)("dev toolbar on a local copy", () => {
  beforeEach(openSignedOut);
  afterEach(() => close());

  it(
    "gives the screens the full height of the window",
    async () => {
      await openPanel(SCREEN);
      expect(
        await evalJs(`(() => {
          const panel = document.querySelector('${PANEL}').getBoundingClientRect();
          const button = document.querySelector('${SCREEN}').getBoundingClientRect();
          return [Math.round(panel.top), button.top - panel.bottom < 16].join();
        })()`),
      ).toBe("16,true");
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "opens a screen of a member from an admin page, and the other tab forgets the App Admin",
    async () => {
      await openAs(RACHEL, "/portal/account");
      await waitForUrlContains("/portal/account/profile");
      await newTab(`${APP_URL}/admin/users`);
      await waitForText("Manage user accounts");
      await waitForSelector(TOOLBAR);

      await select(MAYA);
      await click(INSTEAD);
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
      await select(ANDREW);
      await waitForUrlContains(PAGE);
      await expectPageOf("owner@example.test");

      await select(MAYA);
      await expectPageOf("member@example.test");
      expect(await evalJs("location.pathname")).toBe(PAGE);

      await openAs(RACHEL, "/admin/users");
      await waitForText("Manage user accounts");
      await select(MAYA);
      expect(await explained()).toMatch(
        /^Maya Scott .*Maya has no access to Admin › Users\. The app should refuse\.\s+Try as Maya\s+Open Portal › Dashboard$/,
      );
      expect(await evalJs("location.pathname")).toBe("/admin/users");
      await click(TRY);
      await waitForUrlContains(NORTHWIND);
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "explains the locked page that is clicked, and opens it as a user with access",
    async () => {
      await openAs(MAYA, "/portal/account");
      await waitForUrlContains("/portal/account/profile");
      await openScreen("/admin/audit-log");
      expect(await explained()).toContain("Audit log,Maya has no access to Admin › Audit log.");
      expect(await evalJs("location.pathname")).toBe("/portal/account/profile");
      await click(INSTEAD);
      await waitForUrlContains("/admin/audit-log");
      await expect
        .poll(labelOfTheToolbar, { timeout: 20_000 })
        .toMatch(/Rachel .*Admin › Audit log/);
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "starts with the area of this page open, and the filter or the search opens what matches",
    async () => {
      await openAs(RACHEL, "/admin/users");
      await waitForUrlContains("/admin/users");
      await openPanel(SCREEN);
      expect(await inPanel("section > div > p")).toBe("Open a screen as Rachel");
      expect(oneLine(await inPanel("section > div > ul > li > button"))).toBe(
        "Admin,Portal,Public",
      );
      expect(await inPanel("section > div > ul > li > button[aria-expanded=true]")).toBe("Admin");
      await click(AREA_FILTER);
      await clickOption("Admin");
      expect(oneLine(await inPanel("section > div > ul > li > button"))).toBe("Admin");
      expect(await inPanel('ul[aria-label="Inside Users"] button')).toContain("Pending");
      expect(oneLine(await inPanel("[aria-current=page]"))).toBe("Users You are here");

      await fill(SEARCH, "login");
      expect(await inPanel("section li")).toBe("No screen with that name.");
      await click(AREA_FILTER);
      await clickOption("All areas");
      expect(oneLine(await inPanel("section > div > ul > li > button"))).toBe("Public");
      await fill(SEARCH, "privacy");
      expect(await screensShown()).toContain("Settings Privacy policy Tab");
      expect(await screensShown()).toContain("Legal page Privacy policy Tab");
      await click(`${PANEL} button[title="/admin/settings/legal?subtab=privacy"]`);
      await waitForUrlContains("/admin/settings/legal?subtab=privacy");

      await openPanel(SCREEN);
      await click(`${AREA}[aria-expanded=true]`);
      expect(oneLine(await inPanel("section > div > ul > li > button"))).toBe(
        "Admin You are here,Portal,Public",
      );
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "opens one area at a time with what is inside its pages, and folds the rest around a page",
    async () => {
      const inside = () =>
        evalJs(
          `[...document.querySelectorAll('${PANEL} ul[aria-label^=Inside]')].map((e) => e.ariaLabel).join()`,
        );
      const openAreas = () => inPanel("section > div > ul > li > button[aria-expanded=true]");
      const toggle = (row: string) => evalJs(`document.querySelector('${PANEL} ${row}').click()`);
      await select(MAYA);
      await expectPageOf("member@example.test");
      await openPanel(SCREEN);
      await toggle("section > div > ul > li:nth-child(1) > button");
      expect(await inside()).toBe("Inside Users,Inside Settings,Inside Account");

      await toggle('button[title="/admin/settings"]');
      expect(await inside()).toBe("Inside Settings");
      expect(await explained()).toContain("Settings,Maya has no access to Admin › Settings.");
      expect(
        await evalJs(`(() => {
          const list = document.querySelector('${PANEL} section > div > ul').getBoundingClientRect();
          const page = document.querySelector('${EXPLAINED}').parentElement.getBoundingClientRect();
          return page.top >= list.top && page.bottom <= list.bottom;
        })()`),
      ).toBe("true");
      await toggle('button[aria-label="Inside Users"]');
      expect(await inside()).toBe("Inside Users,Inside Settings");

      await toggle("section > div > ul > li:nth-child(2) > button");
      expect(await openAreas()).toBe("Portal");
      expect(await inside()).toBe("Inside Organization,Inside Account");
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "keeps the session and says why when the sign-in fails",
    async () => {
      await select(ANDREW);
      await expectPageOf("owner@example.test");
      await evalJs(HOLD_THE_REDEMPTION);

      await select(MAYA);
      await waitForSelector(`${PANEL}[aria-busy=true]`);
      expect(await evalJs(`document.querySelectorAll('${PANEL} button:enabled').length`)).toBe("0");
      expect(await evalJs(`document.querySelectorAll('${TOOLBAR} [role=status]').length`)).toBe(
        "1",
      );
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
    "changes nothing while the page has unsaved changes, and says what to do first",
    async () => {
      const legalPage = '[contenteditable="true"][aria-label="Terms of service"]';
      const unsaved = "A sentence that nobody saved.";
      await openAs(RACHEL, "/admin/settings");
      await waitForUrlContains("/admin/settings");
      await open(`${APP_URL}/admin/settings/legal`);
      await waitForSelector(legalPage);
      await evalJs(
        `document.querySelector('${legalPage}').editor.commands.insertContentAt(0, "${unsaved}")`,
      );
      await evalJs(LIST_THE_REQUESTS);

      await select(MAYA);
      await click(TRY);
      await waitForSelector(`${PANEL} [role=alert]`);
      expect(await evalJs(`document.querySelector('${PANEL} [role=alert]').innerText`)).toBe(
        "This page has unsaved changes. Save or discard them first.",
      );
      expect(await evalJs(`document.querySelector('${RACHEL}').ariaCurrent`)).toBe("true");
      expect(await evalJs(`document.querySelector('${legalPage}').textContent`)).toContain(unsaved);
      expect(await evalJs("window.requested.join()")).not.toContain("/api/test-user-sign-in");
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "names a page that is not in the list by its path alone",
    async () => {
      await select(ANDREW);
      await expectPageOf("owner@example.test");
      await open(`${APP_URL}/portal/nothing-here?private=1`);
      await waitForSelector(TOOLBAR);
      expect(await labelOfTheToolbar()).toMatch(/ \/portal\/nothing-here$/);
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "lists the current and the preferred users, and finds the others by name or email",
    async () => {
      const groups = () => inPanel("section li > p");
      await openPanel();
      expect(await groups()).toBe("Current,Preferred,Others");
      expect(await inPanel("ul[aria-label=Current] button")).toBe("Signed out");
      expect(await namesInPanel()).toBe("Signed out,Rachel Peterson,Andrew Philips,Maya Scott");
      expect(await inPanel("ul[aria-label=Others]")).toBe("3 more. Type a name or an email.");

      await fill(SEARCH, " sofia TURNER ");
      expect(await inPanel("ul[aria-label=Others] button")).toContain("Sofia Turner");
      await fill(SEARCH, "owner");
      expect(await namesInPanel()).toBe(
        "Signed out,Rachel Peterson,Andrew Philips,Maya Scott,Marcus Hill",
      );
      await fill(SEARCH, "maya");
      expect(await inPanel("ul[aria-label=Others]")).toBe("Nobody else has that name or email.");

      await fill(SEARCH, "hill");
      await clickRow(rowOf(MARCUS));
      await expectPageOf(MARCUS);
      await openPanel();
      expect(await namesInPanel()).toBe(
        "Marcus Hill,Rachel Peterson,Andrew Philips,Maya Scott,Signed out",
      );
      expect(await inPanel("ul[aria-label=Others]")).toBe("2 more. Type a name or an email.");
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "refuses the deactivated user with the words of the app, and keeps the session",
    async () => {
      await selectOther(MARCUS);
      await expectPageOf("owner-empty@example.test");

      await selectOther(ETHAN);
      await clickButton("Try as Ethan");
      await waitForText("Your account is deactivated.");
      expect(await evalJs(`document.querySelector('${rowOf(MARCUS)}').ariaCurrent`)).toBe("true");

      await open(`${APP_URL}${PAGE}`);
      await expectPageOf("owner-empty@example.test");
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "shows the pending invitation to the user who has one",
    async () => {
      await select(ANDREW);
      await expectPageOf("owner@example.test");

      await evalJs("window.isThePageBefore = true");
      await selectOther(SOFIA);
      await waitForTheNextPage();
      await openScreen("/invitation?token=invitation-of-sofia-turner");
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
      expect(await evalJs("document.activeElement.innerText")).toBe("Signed out");
      for (const user of ["admin@example.test", "owner@example.test", "member@example.test"]) {
        await press("ArrowDown");
        expect(await focused()).toBe(user);
      }
      await press("ArrowDown");
      expect(await focused()).toBe("Find another user");
      for (const key of "hill") await press(key);
      await press("ArrowDown");
      expect(await focused()).toBe("owner-empty@example.test");
      await press("ArrowUp");
      expect(await focused()).toBe("Find another user");
      await press("ArrowDown");
      await press("Enter");
      await expectPageOf("owner-empty@example.test");

      await waitForSelector(SCREEN);
      await evalJs(`document.querySelector("${SCREEN}").focus()`);
      await press("Enter");
      await waitForText("Open a screen as Marcus");
      expect(await focused()).toBe("Find a screen");
      for (const key of "security") await press(key);
      for (const found of ["/admin/account", "/admin/account/security", "/portal/account", PAGE]) {
        await press("ArrowDown");
        expect(await focused()).toBe(found);
      }
      await press("Enter");
      await expectPageOf("owner-empty@example.test");

      await select(SIGNED_OUT);
      await clickButton("Try signed out");
      await waitForUrlContains("/login");
      await waitForText("Signed out");
    },
    TEST_TIMEOUT_MS,
  );
});
