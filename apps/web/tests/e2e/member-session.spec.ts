import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  click,
  close,
  fill,
  open,
  setCookie,
  waitForSelector,
  waitForUrlContains,
} from "./auth/helpers/agent-browser";
import { createAdminClient } from "./auth/helpers/supabase-admin";
import { provisionOAuthFixture, type FixtureHandle } from "./auth/fixtures/oauth-session";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "../utils/suite-address";

const RUN = requireSuiteEnv("E2E");
const APP_URL = suiteAddress("APP_URL");
const E2E_TEST_TIMEOUT_MS = 90_000;
const PROFILE_PATH = "/portal/account/profile";
const DECLINE_COOKIES = '[aria-label="Cookie consent"] button:first-of-type';

async function assertAppReachable(): Promise<void> {
  const res = await fetch(APP_URL, { method: "HEAD" });
  if (!res.ok && res.status !== 405) {
    throw new Error(`Dev server not reachable at ${APP_URL} (status ${res.status}). Run pnpm dev.`);
  }
}

describe.skipIf(!RUN)("Session of a member (E2E)", () => {
  let member: FixtureHandle | null = null;

  beforeAll(async () => {
    await assertAppReachable();
  });

  beforeEach(async () => {
    member = await provisionOAuthFixture();
    await open(`${APP_URL}/`);
    await waitForSelector(DECLINE_COOKIES);
    await click(DECLINE_COOKIES);
    for (const cookie of member.cookies) {
      await setCookie({ ...cookie, path: "/", sameSite: "Lax" });
    }
  });

  afterEach(async () => {
    await close();
    await member?.cleanup();
    member = null;
  });

  it(
    "saves a new name from the profile form",
    async () => {
      await open(`${APP_URL}${PROFILE_PATH}`);
      await waitForSelector("#first-name");
      await fill("#first-name", "Grace");
      await fill("#last-name", "Hopper");
      await click("form:has(#first-name) button[type=submit]");

      await expect
        .poll(
          async () => {
            const { data, error } = await createAdminClient()
              .from("profiles")
              .select("first_name, last_name")
              .eq("id", member?.userId ?? "")
              .single();
            if (error) throw new Error(`could not read the profile: ${error.message}`);
            return data;
          },
          { timeout: 15_000, interval: 500 },
        )
        .toEqual({ first_name: "Grace", last_name: "Hopper" });
    },
    E2E_TEST_TIMEOUT_MS,
  );

  it(
    "sends a member who opens /admin to the portal",
    async () => {
      await open(`${APP_URL}/admin/users`);
      const final = await waitForUrlContains("/portal/dashboard", 20_000);
      expect(final.startsWith("/portal/dashboard")).toBe(true);
    },
    E2E_TEST_TIMEOUT_MS,
  );

  it(
    "asks for a new login after logout",
    async () => {
      await open(`${APP_URL}${PROFILE_PATH}`);
      await waitForSelector("#first-name");
      await open(`${APP_URL}/logout`);
      await waitForUrlContains("/login", 20_000);

      await open(`${APP_URL}${PROFILE_PATH}`);
      const final = await waitForUrlContains("/login?return-url=", 20_000);
      expect(final.startsWith("/login?return-url=")).toBe(true);
    },
    E2E_TEST_TIMEOUT_MS,
  );
});
