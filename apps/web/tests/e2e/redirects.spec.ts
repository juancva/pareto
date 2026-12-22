import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { open, setCookie, waitForUrlContains, close } from "./auth/helpers/agent-browser";
import { provisionOAuthFixture, type FixtureHandle } from "./auth/fixtures/oauth-session";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "../utils/suite-address";

const RUN = requireSuiteEnv("E2E");
const APP_URL = suiteAddress("APP_URL");
const E2E_TEST_TIMEOUT_MS = 60_000;

async function assertAppReachable(): Promise<void> {
  const res = await fetch(APP_URL, { method: "HEAD" });
  if (!res.ok && res.status !== 405) {
    throw new Error(`Dev server not reachable at ${APP_URL} (status ${res.status}). Run pnpm dev.`);
  }
}

async function installSession(fixture: FixtureHandle): Promise<void> {
  await open(`${APP_URL}/`);
  for (const cookie of fixture.cookies) {
    await setCookie({ ...cookie, path: "/", sameSite: "Lax" });
  }
}

describe.skipIf(!RUN)("Route index redirects (E2E)", () => {
  let fixture: FixtureHandle | null = null;

  beforeAll(async () => {
    await assertAppReachable();
  });

  afterEach(async () => {
    await close().catch(() => undefined);
    if (fixture) {
      await fixture.cleanup();
      fixture = null;
    }
  });

  it(
    "/portal redirects an authenticated user to /portal/dashboard",
    async () => {
      fixture = await provisionOAuthFixture();
      await installSession(fixture);
      await open(`${APP_URL}/portal`);
      const final = await waitForUrlContains("/portal/dashboard", 20_000);
      expect(final.startsWith("/portal/dashboard")).toBe(true);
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
