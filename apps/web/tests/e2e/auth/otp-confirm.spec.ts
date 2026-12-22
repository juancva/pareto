import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { navigateAndReadLocation, waitForUrlContains, close } from "./helpers/agent-browser";
import { createAdminClient } from "./helpers/supabase-admin";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";

const RUN = requireSuiteEnv("E2E");
const APP_URL = process.env.APP_URL ?? "http://localhost:3000";
const E2E_TEST_TIMEOUT_MS = 60_000;
const RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

async function assertAppReachable(): Promise<void> {
  const res = await fetch(APP_URL, { method: "HEAD" });
  if (!res.ok && res.status !== 405) {
    throw new Error(`Dev server not reachable at ${APP_URL}. Run pnpm dev.`);
  }
}

describe.skipIf(!RUN)("OTP confirm route E2E (/confirm)", () => {
  let createdUserId: string | null = null;

  beforeAll(async () => {
    await assertAppReachable();
  });

  afterEach(async () => {
    await close().catch(() => undefined);
    if (createdUserId) {
      await deleteTestUser(createAdminClient(), createdUserId);
      createdUserId = null;
    }
  });

  it(
    "missing params redirects to /error?reason=invalid-params",
    async () => {
      const location = await navigateAndReadLocation(`${APP_URL}/confirm`);
      expect(location).toBe("/error?reason=invalid-params");
    },
    E2E_TEST_TIMEOUT_MS,
  );

  it(
    "a bad token_hash redirects to /error?reason=otp-failed",
    async () => {
      const location = await navigateAndReadLocation(
        `${APP_URL}/confirm?token_hash=not-a-real-token&type=signup`,
      );
      expect(location).toBe("/error?reason=otp-failed");
    },
    E2E_TEST_TIMEOUT_MS,
  );

  it(
    "a real token_hash verifies and lands on the dashboard",
    async () => {
      const admin = createAdminClient();
      const email = `otp-confirm-${RUN_ID}@example.com`;
      const password = "Ab12345678.";
      const { data, error } = await admin.auth.admin.generateLink({
        type: "signup",
        email,
        password,
      });
      if (error || !data.user) {
        throw new Error(`generateLink failed: ${error?.message ?? "no user"}`);
      }
      createdUserId = data.user.id;
      const tokenHash = data.properties?.hashed_token;
      expect(tokenHash).toBeTruthy();

      const location = await navigateAndReadLocation(
        `${APP_URL}/confirm?token_hash=${tokenHash}&type=signup`,
      );
      const final = location.startsWith("/portal/dashboard")
        ? location
        : await waitForUrlContains("/portal/dashboard", 20_000);
      expect(final.startsWith("/portal/dashboard")).toBe(true);
    },
    E2E_TEST_TIMEOUT_MS,
  );
});
