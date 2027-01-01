import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  close,
  evalJs,
  open,
  setCookie,
  waitForSelector,
  waitForUrlContains,
} from "./auth/helpers/agent-browser";
import { provisionOAuthFixture, type FixtureHandle } from "./auth/fixtures/oauth-session";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "../utils/suite-address";

const RUN = requireSuiteEnv("E2E");
const APP_URL = suiteAddress("APP_URL");
const E2E_TEST_TIMEOUT_MS = 90_000;
const PROFILE_PATH = "/portal/account/profile";
const DECLINE_COOKIES = 'localStorage.setItem("cookie-consent", "denied")';

describe.skipIf(!RUN)("Session of a member (E2E)", () => {
  let member: FixtureHandle | null = null;

  beforeEach(async () => {
    member = await provisionOAuthFixture();
    await open(`${APP_URL}/`);
    await evalJs(DECLINE_COOKIES);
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
    "sends a member who opens /admin to the portal",
    async () => {
      await open(`${APP_URL}/admin/users`);
      const final = await waitForUrlContains("/portal/w/", 20_000);
      expect(final.startsWith("/portal/w/")).toBe(true);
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
