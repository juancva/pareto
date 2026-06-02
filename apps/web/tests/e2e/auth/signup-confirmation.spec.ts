/**
 * Signup confirmation E2E suite (TC004).
 *
 * @priority P0 - broken confirmation email = users can never activate accounts
 * @type E2E (real local Supabase + real dev server + Mailpit + agent-browser)
 * @gate process.env.E2E === "1"
 * @runtime ~20-30s (sign-up form fill + Mailpit poll + link navigation)
 * @pre-req
 *   1. `pnpm supabase:start` (GoTrue on http://127.0.0.1:54321, Mailpit on http://127.0.0.1:54324)
 *   2. `pnpm dev` (Next.js on http://localhost:3000)
 *   3. `agent-browser` CLI on PATH (v0.22+)
 *   4. `enable_confirmations = true` in supabase/config.toml (line 248 -- already set)
 *
 * Run:
 *   E2E=1 pnpm --filter @pareto/web test:e2e
 *
 * What this covers:
 *   - The sign-up form submits and GoTrue sends a real confirmation email.
 *   - Mailpit captures that email (no simulation, no generateLink shortcut --
 *     per ADR-0109, this E2E path MUST use real email).
 *   - Clicking the confirmation link lands the user on the authenticated
 *     dashboard (/portal/dashboard).
 *   - The confirmation-ON path fires the welcome email at /callback (welcome=1
 *     marker), verified via the has_welcome_email RPC (A1a regression guard).
 *
 * Observable success signal: after following the confirmation link the browser
 * URL starts with /portal/dashboard (the DEFAULT_AUTHENTICATED_ROUTE). The
 * proxy serves this route only to authenticated sessions, so reaching it proves
 * the full chain: sign-up -> email -> confirm -> session -> dashboard.
 */

import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { User } from "@supabase/supabase-js";
import {
  open,
  waitNetworkIdle,
  waitForSelector,
  waitForUrlContains,
  fill,
  click,
  check,
  getCount,
  close,
} from "./helpers/agent-browser";
import { clearMailpit, getEmailLink } from "./helpers/mailpit";
import { createAdminClient } from "./helpers/supabase-admin";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";

// As of 2026-05-26 the template ships enable_confirmations = false (zero-friction
// signup, see supabase/config.toml). This suite asserts the confirmation-ON flow
// (real confirmation email + link click), so it only runs when a fork has flipped
// confirmations back on AND opts in explicitly via E2E_CONFIRMATIONS=1. Without
// this guard the suite would be a landmine: `E2E=1` alone would run it against a
// config where no confirmation email is ever sent, and it would hang on the Mailpit
// poll. TODO (handoff): add a sibling spec for the direct-entry flow (signup ->
// immediate session -> welcome email in Mailpit).
// requireSuiteEnv enforces the PRIMARY E2E flag loudly in CI; E2E_CONFIRMATIONS stays an
// opt-in plain skip (this suite intentionally does not run unless a fork flips it on).
const RUN = requireSuiteEnv("E2E") && process.env.E2E_CONFIRMATIONS === "1";
const APP_URL = process.env.APP_URL ?? "http://localhost:3000";

// Give generous headroom: sign-up form + GoTrue SMTP + Mailpit poll can take
// several seconds each. 90s is well above the expected 20-30s ceiling.
const E2E_TEST_TIMEOUT_MS = 90_000;

// Per-run unique suffix so concurrent or repeated runs never collide on the
// unique email constraint in auth.users.
const RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

async function assertAppReachable(): Promise<void> {
  try {
    const res = await fetch(APP_URL, { method: "HEAD" });
    if (!res.ok && res.status !== 405) {
      throw new Error(`HEAD ${APP_URL} returned ${res.status}`);
    }
  } catch (err) {
    throw new Error(
      `Dev server not reachable at ${APP_URL}. Run \`pnpm dev\` and retry.\n` +
        `Underlying error: ${(err as Error).message}`,
    );
  }
}

describe.skipIf(!RUN)("Signup confirmation E2E (TC004)", () => {
  // Track the provisioned user ID for cleanup even if the test fails before
  // the test body can clean up.
  let createdUserId: string | null = null;

  const adminClient = createAdminClient();

  beforeAll(async () => {
    await assertAppReachable();
  });

  beforeEach(async () => {
    // Clear inbox so messages from previous runs cannot satisfy the poll.
    await clearMailpit();
    createdUserId = null;
  });

  afterEach(async () => {
    // Close the browser session regardless of test outcome.
    await close().catch(() => undefined);
    // Delete the provisioned user so repeated runs start clean.
    if (createdUserId) {
      await adminClient.auth.admin.deleteUser(createdUserId).catch(() => undefined);
      createdUserId = null;
    }
  });

  it(
    "confirms account via real email link and lands on dashboard",
    async () => {
      const email = `confirm-e2e-${RUN_ID}@example.com`;
      const password = "ConfirmE2E!2026";
      const startedAt = new Date();

      // Step 1: fill the sign-up form via agent-browser native commands.
      // waitForSelector absorbs the Next.js dev-mode lazy-compile delay on first
      // hit: the page may take several seconds to be ready after `open`.
      await open(`${APP_URL}/sign-up`);
      await waitForSelector("input[name=password]", 20_000);

      // Use native fill so React Hook Form registers the changes correctly.
      // evalJs value-injection bypasses React's synthetic event system and
      // leaves the form in an invalid state where submit is a no-op.
      await fill("input[name=email]", email);
      await fill("input[name=password]", password);
      await fill("input[name=confirmPassword]", password);

      // The consent gate (NEXT_PUBLIC_TERMS_VERSION=1.0) renders a #terms
      // checkbox and keeps the submit button disabled until it is checked.
      // This guard makes the spec portable to forks where consent is off.
      if ((await getCount("#terms")) > 0) {
        await check("#terms");
      }

      await click("button[type=submit]");
      await waitNetworkIdle();

      // Step 2: GoTrue has queued the confirmation email; Mailpit captured it.
      // `getEmailLink` polls until the email arrives or times out.
      const confirmLink = await getEmailLink(email, {
        since: startedAt,
        subjectIncludes: "Confirm",
        timeoutMs: 20_000,
      });

      // Capture the userId from Mailpit's email so we can clean up even if
      // navigation fails. Admin lookup by email is the only reliable way.
      const { data: userLookup } = await adminClient.auth.admin.listUsers();
      const createdUser = userLookup?.users?.find((u: User) => u.email === email);
      if (createdUser) createdUserId = createdUser.id;

      // Step 3: follow the confirmation link. This exercises the full chain:
      // GoTrue verify -> /callback -> exchangeCodeForSession -> dashboard. That
      // is a multi-redirect chain, so poll for the final URL instead of reading
      // location after a fixed settle (which lands mid-chain on /callback).
      await open(confirmLink);
      const location = await waitForUrlContains("/portal/dashboard");

      // Observable success: the proxy serves /portal/dashboard only to
      // authenticated sessions. Landing here proves confirmation succeeded.
      expect(location.startsWith("/portal/dashboard")).toBe(true);

      // A1a regression guard: the confirmation-ON path must fire the welcome
      // email at /callback (via the welcome=1 marker on emailRedirectTo). The
      // trigger is awaited before redirect, so the welcome row exists by the time
      // we reach the dashboard. has_welcome_email is the same SECURITY DEFINER RPC
      // the Route Handler uses for idempotency. Poll briefly for residual async.
      if (createdUserId) {
        let welcomeSent = false;
        for (let i = 0; i < 10; i++) {
          const { data } = await adminClient.rpc("has_welcome_email", {
            p_user_id: createdUserId,
          });
          if (data === true) {
            welcomeSent = true;
            break;
          }
          await new Promise((resolve) => setTimeout(resolve, 500));
        }
        expect(welcomeSent, "welcome email should be logged after confirmation-ON signup").toBe(
          true,
        );
      }
    },
    E2E_TEST_TIMEOUT_MS,
  );
});
