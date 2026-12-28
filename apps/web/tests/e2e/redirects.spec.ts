import { afterEach, describe, expect, it } from "vitest";
import { open, setCookie, waitForUrlContains, close } from "./auth/helpers/agent-browser";
import { provisionOAuthFixture, type FixtureHandle } from "./auth/fixtures/oauth-session";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "../utils/suite-address";

const RUN = requireSuiteEnv("E2E");
const APP_URL = suiteAddress("APP_URL");
const E2E_TEST_TIMEOUT_MS = 60_000;

async function installSession(fixture: FixtureHandle): Promise<void> {
  await open(`${APP_URL}/`);
  for (const cookie of fixture.cookies) {
    await setCookie({ ...cookie, path: "/", sameSite: "Lax" });
  }
}

describe.skipIf(!RUN)("Route index redirects (E2E)", () => {
  let fixture: FixtureHandle | null = null;

  afterEach(async () => {
    await close().catch(() => undefined);
    if (fixture) {
      await fixture.cleanup();
      fixture = null;
    }
  });

  it(
    "/portal opens an organization of the person",
    async () => {
      fixture = await provisionOAuthFixture();
      await installSession(fixture);
      await open(`${APP_URL}/portal`);
      const final = await waitForUrlContains("/portal/o/", 20_000);
      expect(final.startsWith("/portal/o/")).toBe(true);
    },
    E2E_TEST_TIMEOUT_MS,
  );

  it(
    "/admin redirects an authenticated admin to /admin/dashboard",
    async () => {
      fixture = await provisionOAuthFixture({ appRole: "admin" });

      await installSession(fixture);
      await open(`${APP_URL}/admin`);
      const final = await waitForUrlContains("/admin/dashboard", 20_000);
      expect(final.startsWith("/admin/dashboard")).toBe(true);
    },
    E2E_TEST_TIMEOUT_MS,
  );
});
