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
const SEARCH = `${PANEL} input`;
const ROLE_FILTER = `${PANEL} [role=combobox]`;
const SIGNED_OUT = `${PANEL} li:last-child button`;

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

async function openPanel() {
  await waitForSelector(TOOLBAR);
  await click(TOOLBAR);
}

async function choose(row: string) {
  await openPanel();
  await click(row);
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

const namesInPanel = () => inPanel("li button > span:first-child > span:first-child > span");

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
    await choose(MAYA);
    await expectPageOf("member@example.test");
    await openPanel();
    await clickButton("Devices");
    await waitForSelector(FRAME);
  });
  afterEach(() => close());

  it(
    "shows the page with its session, without the toolbar, and gives the focus back",
    async () => {
      await expect
        .poll(() => inFrame("document.querySelector('main')?.innerText ?? ''"), { timeout: 20_000 })
        .toContain("Current address: member@example.test");
      expect(await inFrame("location.pathname")).toBe(PAGE);
      const toolbarAppearsInFrame = expect
        .poll(() => inFrame(`document.querySelectorAll('${TOOLBAR}').length`), { timeout: 5_000 })
        .toBe("1");
      await expect(toolbarAppearsInFrame).rejects.toThrow();
      expect(await evalJs("document.activeElement.ariaLabel")).toBe("Phone");

      await press("Escape");
      await expect.poll(() => evalJs(`document.querySelectorAll('${FRAME}').length`)).toBe("0");
      expect(await evalJs(`document.activeElement.matches('${TOOLBAR}')`)).toBe("true");
      expect(await evalJs("location.pathname")).toBe(PAGE);
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "takes the size of a device in both directions, or the one that is typed",
    async () => {
      await expectView({ device: "iPhone", width: 402, height: 874 });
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

      await choosePreset("Device", "Android 360 × 800");
      await expectView({ device: "Android", width: 360, height: 800 });
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "changes the zoom and not the size of the page",
    async () => {
      const phone = { device: "iPhone", width: 402, height: 874 };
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
    },
    TEST_TIMEOUT_MS,
  );
});

describe.skipIf(!onDevServer)("dev toolbar on a local copy", () => {
  beforeEach(openSignedOut);
  afterEach(() => close());

  it(
    "changes the user on the same page, and the other tab forgets the previous one",
    async () => {
      await choose(RACHEL);
      await waitForUrlContains(PAGE);
      await expectPageOf("admin@example.test");

      await newTab(`${APP_URL}${PAGE}`);
      await expectPageOf("admin@example.test");
      await choose(MAYA);
      await expectPageOf("member@example.test");
      expect(await evalJs("location.pathname")).toBe(PAGE);

      await switchTab("t1");
      await expectPageOf("member@example.test");
      expect(await evalJs("document.body.innerText")).not.toMatch(/Rachel|admin@example\.test/);
      expect(await evalJs("location.pathname")).toBe(PAGE);
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "keeps the session and says why when the sign-in fails",
    async () => {
      await choose(ANDREW);
      await expectPageOf("owner@example.test");
      await evalJs(HOLD_THE_REDEMPTION);

      await choose(MAYA);
      await waitForSelector(`${PANEL}[aria-busy=true]`);
      expect(await evalJs(`document.querySelectorAll('${PANEL} li button:enabled').length`)).toBe(
        "0",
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
      expect(await inPanel("li")).toBe("No user with that name.");
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "refuses the deactivated user with the words of the app, and keeps the session",
    async () => {
      await choose(MARCUS);
      await expectPageOf("owner-empty@example.test");

      await choose(ETHAN);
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
      await choose(ANDREW);
      await expectPageOf("owner@example.test");

      await choose(SOFIA);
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
      await press("Tab");
      await press("Enter");
      await expectPageOf("owner-empty@example.test");

      await choose(SIGNED_OUT);
      await waitForUrlContains("/login");
      await waitForText("Signed out");
    },
    TEST_TIMEOUT_MS,
  );
});
