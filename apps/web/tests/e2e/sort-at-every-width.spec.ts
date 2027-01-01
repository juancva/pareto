import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  close,
  evalJs,
  open,
  setCookie,
  setViewport,
  waitForHydration,
} from "./auth/helpers/agent-browser";
import { provisionOAuthFixture, type FixtureHandle } from "./auth/fixtures/oauth-session";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "../utils/suite-address";

const RUN = requireSuiteEnv("E2E");
const APP_URL = suiteAddress("APP_URL");
const E2E_TEST_TIMEOUT_MS = 90_000;
const WAIT = { timeout: 20_000, interval: 100 };

const LIST = "[data-slot=table-with-overflow-affordance]";
const LIST_WIDTH = `document.querySelector("${LIST}").offsetWidth`;
const HIDDEN_WIDTH = `(() => {
  const { scrollWidth, clientWidth } = document.querySelector("${LIST} [data-slot=table-container]");
  return scrollWidth - clientWidth;
})()`;

const CHANGE_THE_VISIBLE_SORT = `(() => {
  const controls = [
    ...document.querySelectorAll("button[aria-label='Descending. Change to ascending']"),
    ...document.querySelectorAll("th[aria-sort=descending] button"),
  ].filter((control) => control.offsetWidth > 0);
  if (controls.length === 1) controls[0].click();
  return controls.length;
})()`;

describe.skipIf(!RUN)("Sorting a list (E2E)", () => {
  let person: FixtureHandle;

  beforeEach(async () => {
    person = await provisionOAuthFixture({ appRole: "admin" });
    await open(`${APP_URL}/`);
    for (const cookie of person.cookies) {
      await setCookie({ ...cookie, path: "/", sameSite: "Lax" });
    }
  });

  afterEach(async () => {
    await close();
    await person.cleanup();
  });

  it.each(["/admin/emails", "/admin/users"])(
    "%s always shows one control that changes the order",
    async (path) => {
      for (const [viewport, narrowest, widest] of [
        [600, 0, 671],
        [820, 672, 895],
        [1280, 896, Infinity],
      ] as const) {
        await setViewport(viewport, 900);
        await open(`${APP_URL}${path}`);
        await waitForHydration(`${LIST} tbody tr`);
        const width = Number(await evalJs(LIST_WIDTH));
        expect(width).toBeGreaterThanOrEqual(narrowest);
        expect(width).toBeLessThanOrEqual(widest);
        expect(await evalJs(HIDDEN_WIDTH)).toBe("0");
        await expect.poll(() => evalJs(CHANGE_THE_VISIBLE_SORT), WAIT).toBe("1");
        await expect.poll(() => evalJs("location.search"), WAIT).toContain("sort-dir=asc");
      }
    },
    E2E_TEST_TIMEOUT_MS,
  );
});
