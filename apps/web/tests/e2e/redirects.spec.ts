/**
 * Route redirect E2E suite.
 *
 * @priority P1 - the portal/admin index redirects are the entry points users hit
 * @type E2E (real local Supabase + real dev server + agent-browser headless)
 * @gate process.env.E2E === "1"
 * @pre-req
 *   1. `pnpm supabase:start` (GoTrue on http://127.0.0.1:54321)
 *   2. `pnpm dev` (Next.js on http://localhost:3000)
 *   3. `agent-browser` CLI on PATH
 *
 * Run: E2E=1 pnpm --filter @pareto/web test:e2e
 *
 * What this covers (the two index redirects from CLAUDE.md Route Structure):
 *   - /portal -> /portal/dashboard (page-level redirect, apps/web/app/(app)/portal/page.tsx)
 *   - /admin  -> /admin/users      (next.config.ts redirects(), 308)
 *
 * Both require an authenticated session so the proxy does not bounce to /login first;
 * /admin additionally requires an admin role so the post-redirect proxy check passes.
 * Sessions are minted via provisionOAuthFixture (real GoTrue JWT in the sb-* cookie),
 * the admin user promoted via service-role (is_admin() reads profiles.app_role).
 */

import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { open, setCookie, waitForUrlContains, close } from "./auth/helpers/agent-browser";
import { provisionOAuthFixture, type FixtureHandle } from "./auth/fixtures/oauth-session";
import { createAdminClient } from "./auth/helpers/supabase-admin";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";

const RUN = requireSuiteEnv("E2E");
const APP_URL = process.env.APP_URL ?? "http://localhost:3000";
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
    "/admin redirects an authenticated admin to /admin/users",
    async () => {
      fixture = await provisionOAuthFixture();
      // Promote to admin so the post-redirect proxy admin check passes.
      const admin = createAdminClient();
      const { error } = await admin
        .from("profiles")
        .update({ app_role: "admin" })
        .eq("id", fixture.userId);
      if (error) throw new Error(`promote to admin failed: ${error.message}`);

      await installSession(fixture);
      await open(`${APP_URL}/admin`);
      const final = await waitForUrlContains("/admin/users", 20_000);
      expect(final.startsWith("/admin/users")).toBe(true);
    },
    E2E_TEST_TIMEOUT_MS,
  );
});
