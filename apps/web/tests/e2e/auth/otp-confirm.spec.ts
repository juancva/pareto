/**
 * OTP confirm route E2E suite (/confirm).
 *
 * @priority P0 - /confirm verifies the email-OTP token_hash and is the entry point
 *   for signup/recovery/email-change confirmation links.
 * @type E2E (real local Supabase + real dev server + agent-browser headless)
 * @gate process.env.E2E === "1" (negatives); positive needs a mintable token.
 * @pre-req
 *   1. `pnpm supabase:start` (GoTrue on http://127.0.0.1:54321)
 *   2. `pnpm dev` (Next.js on http://localhost:3000)
 *   3. `agent-browser` CLI on PATH
 *
 * Run: E2E=1 pnpm --filter @pareto/web test:e2e
 *
 * What this covers (apps/web/app/(auth)/confirm/route.ts):
 *   - missing/invalid params -> /error?reason=invalid-params (negative, no token)
 *   - a bad token_hash       -> /error?reason=otp-failed     (negative)
 *   - a real token_hash minted via admin.generateLink verifies and lands the user
 *     on the authenticated dashboard (positive; the route's verifyOtp success path)
 *
 * The positive case uses admin.generateLink (a real GoTrue-signed token_hash) rather
 * than reading a delivered email: signup-confirmation.spec.ts already covers the real
 * email -> link chain via /callback. This spec isolates the /confirm route contract
 * (token_hash + type verification), which the unit test (confirm-route.test.ts) mocks.
 */

import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { navigateAndReadLocation, waitForUrlContains, close } from "./helpers/agent-browser";
import { createAdminClient } from "./helpers/supabase-admin";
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
      await createAdminClient()
        .auth.admin.deleteUser(createdUserId)
        .catch(() => undefined);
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
      const password = "Password123!";
      // generateLink mints a real, GoTrue-signed token_hash for the signup OTP.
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

      // /confirm verifies the token and redirects; the server redirect may chain
      // (confirm -> dashboard), so poll the final URL.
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
