import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  click,
  close,
  evalJs,
  fill,
  open,
  setCookie,
  waitForSelector,
} from "./auth/helpers/agent-browser";
import { createAdminClient } from "./auth/helpers/supabase-admin";
import { provisionOAuthFixture, type FixtureHandle } from "./auth/fixtures/oauth-session";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import { createOrganization, publicIdOf, setMembership } from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "../utils/suite-address";

const RUN = requireSuiteEnv("E2E");
const APP_URL = suiteAddress("APP_URL");
const TIMEOUT_BEFORE_THE_FIRST_TIMED_REFETCH_MS = 120_000;
const SHOWN_WITHIN_MS = 5_000;
const QUIET_LONGER_THAN_THE_CONNECTION_CHECK_MS = 7_000;
const DECLINE_COOKIES = '[aria-label="Cookie consent"] button:first-of-type';

const viewer = { session: `e2e-${process.pid}-viewer` };
const editor = { session: `e2e-${process.pid}-editor` };

describe.skipIf(!RUN)("A name that a colleague changes (E2E)", () => {
  const admin = createAdminClient();
  let ada: FixtureHandle;
  let grace: FixtureHandle;
  let acme: string;

  const signIn = async (person: FixtureHandle, browser: typeof viewer) => {
    await open(`${APP_URL}/`, browser);
    await waitForSelector(DECLINE_COOKIES, 20_000, browser);
    await click(DECLINE_COOKIES, browser);
    for (const cookie of person.cookies) {
      await setCookie({ ...cookie, path: "/", sameSite: "Lax" }, browser);
    }
  };

  beforeEach(async () => {
    ada = await provisionOAuthFixture();
    grace = await provisionOAuthFixture();
    acme = await createOrganization(admin, "Acme");
    await setMembership(admin, acme, ada.userId, "owner");
    await setMembership(admin, acme, grace.userId, "member");
    await signIn(ada, viewer);
    await signIn(grace, editor);
  });

  afterEach(async () => {
    await close(viewer);
    await close(editor);
    await deleteTestColleagues(admin, [ada.userId, grace.userId]);
    await admin.from("organizations").delete().eq("id", acme);
  });

  const waitUntilSettled = async () => {
    let reads = "";
    let quietSince = Date.now();
    while (Date.now() - quietSince < QUIET_LONGER_THAN_THE_CONNECTION_CHECK_MS) {
      const now = await evalJs(
        "String(performance.getEntriesByType('resource').filter(({ name }) => /rest[/]v1|_rsc=/.test(name)).length)",
        viewer,
      );
      if (now !== reads) quietSince = Date.now();
      reads = now;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  };

  const watchForReloadsAndTabChanges = () =>
    evalJs(
      `window.interruptions = [];
       for (const type of ["visibilitychange", "focus", "blur", "pagehide"])
         window.addEventListener(type, () => window.interruptions.push(type), true);
       document.visibilityState`,
      viewer,
    );

  const saveName = async (firstName: string) => {
    await fill("#first-name", firstName, editor);
    await fill("#last-name", "Hopper", editor);
    await click("form:has(#first-name) button[type=submit]", editor);
  };

  it(
    "shows in the open page of another person within 5 seconds, twice in a row, without a reload or a tab change",
    async () => {
      await open(`${APP_URL}/portal/account/profile`, editor);
      await waitForSelector("#first-name", 20_000, editor);
      const publicId = await publicIdOf(admin, "organizations", acme);
      await open(`${APP_URL}/portal/o/${publicId}/organization`, viewer);
      const page = () => evalJs("document.querySelector('main')?.innerText ?? ''", viewer);
      await expect.poll(page, { timeout: 20_000, interval: 300 }).toContain("(you)");
      await waitUntilSettled();
      expect(await watchForReloadsAndTabChanges()).toBe("visible");

      for (const firstName of ["Grace", "Amazing Grace"]) {
        const fullName = `${firstName} Hopper`;
        expect(await page()).not.toContain(fullName);
        await saveName(firstName);
        await expect
          .poll(page, { timeout: SHOWN_WITHIN_MS, interval: 100 })
          .toMatch(new RegExp(`^${fullName}$`, "m"));
      }

      expect(await evalJs("JSON.stringify(window.interruptions ?? 'reloaded')", viewer)).toBe("[]");
    },
    TIMEOUT_BEFORE_THE_FIRST_TIMED_REFETCH_MS,
  );
});
