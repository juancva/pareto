import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  click,
  clickButton,
  close,
  evalJs,
  open,
  setCookie,
  waitForSelector,
  waitForText,
  waitForUrlContains,
} from "./auth/helpers/agent-browser";
import { provisionOAuthFixture, type FixtureHandle } from "./auth/fixtures/oauth-session";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "../utils/suite-address";

const RUN = requireSuiteEnv("E2E");
const APP_URL = suiteAddress("APP_URL");
const TIMEOUT_MS = 120_000;
const TEXT = '[contenteditable="true"][aria-label="Terms of service"]';
const GENERAL_TAB = 'a[href="/admin/settings/general"]';
const LEGAL_TAB = 'a[href="/admin/settings/legal"]';
const USERS = 'a[href="/admin/users"]';
const UNSAVED = "A sentence that nobody saved.";

describe.skipIf(!RUN)("An App Admin leaves an unsaved legal page (E2E)", () => {
  let editor: FixtureHandle;

  beforeEach(async () => {
    editor = await provisionOAuthFixture({ appRole: "admin" });
    await open(`${APP_URL}/`);
    await evalJs('localStorage.setItem("cookie-consent", "denied")');
    for (const cookie of editor.cookies) {
      await setCookie({ ...cookie, path: "/", sameSite: "Lax" });
    }
  });

  afterEach(async () => {
    await close();
    await editor.cleanup();
  });

  it(
    "does not ask once the change is undone",
    async () => {
      const text = () => evalJs(`document.querySelector('${TEXT}').textContent`);
      const run = (call: string) =>
        evalJs(`document.querySelector('${TEXT}').editor.commands.${call}`);
      await open(`${APP_URL}/admin/settings/legal`);
      await waitForSelector(TEXT);
      const before = await text();
      await run(`insertContentAt(0, "${UNSAVED}")`);
      expect(await text()).toContain(UNSAVED);
      await run("undo()");
      expect(await text()).toBe(before);
      await click(USERS);
      await waitForUrlContains("/admin/users");
      expect(await evalJs('document.querySelector("[role=alertdialog]") === null')).toBe("true");
    },
    TIMEOUT_MS,
  );

  it(
    "asks only when it leaves the settings, because their tabs keep the text",
    async () => {
      const text = () => evalJs(`document.querySelector('${TEXT}')?.textContent ?? ""`);
      const hasQuestion = () => evalJs('document.querySelector("[role=alertdialog]") !== null');
      await open(`${APP_URL}/admin/settings/legal`);
      await waitForSelector(TEXT);
      await evalJs(
        `document.querySelector('${TEXT}').editor.commands.insertContentAt(0, "${UNSAVED}")`,
      );
      expect(await text()).toContain(UNSAVED);

      await click(GENERAL_TAB);
      await waitForUrlContains("/admin/settings/general");
      expect(await hasQuestion()).toBe("false");
      await click(LEGAL_TAB);
      await waitForUrlContains("/admin/settings/legal");
      await waitForSelector(TEXT);
      expect(await text()).toContain(UNSAVED);

      await click(USERS);
      await waitForText("Leave without saving?");
      await clickButton("Cancel");
      await expect.poll(hasQuestion).toBe("false");
      expect(await text()).toContain(UNSAVED);

      await click(USERS);
      await waitForText("Leave without saving?");
      await clickButton("Leave");
      await waitForUrlContains("/admin/users");
    },
    TIMEOUT_MS,
  );
});
