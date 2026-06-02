/**
 * Signup direct-entry E2E suite (zero-friction signup, the current template default).
 *
 * @priority P0 - broken signup = no new users can ever enter the app
 * @type E2E (real local Supabase + real dev server + agent-browser)
 * @gate process.env.E2E === "1"
 * @runtime ~20-30s (sign-up form fill + dashboard redirect + welcome RPC poll)
 * @pre-req
 *   1. `pnpm supabase:start` (GoTrue on http://127.0.0.1:54321)
 *   2. `enable_confirmations = false` in supabase/config.toml (template default since 2026-05-26).
 *      Verify with: `docker exec supabase_auth_pareto env | grep MAILER_AUTOCONFIRM` (true = off).
 *   3. `pnpm dev` (Next.js on http://localhost:3000)
 *   4. `agent-browser` CLI on PATH (v0.22+)
 *
 * Run:
 *   E2E=1 pnpm --filter @pareto/web test:e2e
 *
 * What this covers (the NEW default flow, complementing signup-confirmation.spec.ts
 * which covers the confirmation-ON flow behind E2E_CONFIRMATIONS=1):
 *   - The sign-up form submits and GoTrue returns a session IMMEDIATELY (no email
 *     confirmation step). The user lands on the authenticated dashboard.
 *   - The welcome email is triggered by the client (sign-up-form.tsx, `if (data.session)`
 *     branch) via POST /api/auth/post-signup-email, which logs the email row.
 *
 * Welcome-email assertion strategy (IMPORTANT): we assert via the `has_welcome_email`
 * RPC, NOT via Mailpit. The welcome email is sent through `lib/email`, which locally
 * falls back to a console log (RESEND_API_KEY is unset in dev), so it NEVER reaches
 * Mailpit in local runs. A Mailpit poll for "Welcome" would hang until timeout. The
 * RPC reads the `email_log` row written for idempotency, so it is the robust,
 * deterministic signal that the welcome chain fired. (Mailpit IS the right tool for
 * the confirmation/recovery specs because those emails are sent by GoTrue over SMTP.)
 *
 * Observable success signal: after submitting sign-up the browser URL starts with
 * /portal/dashboard (the DEFAULT_AUTHENTICATED_ROUTE). The proxy serves this route
 * only to authenticated sessions, so reaching it proves the full chain:
 * sign-up -> immediate session -> dashboard.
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
import { createAdminClient } from "./helpers/supabase-admin";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";

const RUN = requireSuiteEnv("E2E");
const APP_URL = process.env.APP_URL ?? "http://localhost:3000";

// Generous headroom: sign-up form + GoTrue + dashboard redirect + welcome RPC poll.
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

describe.skipIf(!RUN)("Signup direct-entry E2E (zero-friction default)", () => {
  let createdUserId: string | null = null;

  const adminClient = createAdminClient();

  beforeAll(async () => {
    await assertAppReachable();
  });

  beforeEach(() => {
    createdUserId = null;
  });

  afterEach(async () => {
    await close().catch(() => undefined);
    if (createdUserId) {
      await adminClient.auth.admin.deleteUser(createdUserId).catch(() => undefined);
      createdUserId = null;
    }
  });

  it(
    "signs up, lands on dashboard immediately, and fires the welcome email",
    async () => {
      const email = `direct-e2e-${RUN_ID}@example.com`;
      const password = "DirectE2E!2026";

      // Step 1: fill the sign-up form via agent-browser native commands.
      // waitForSelector absorbs the Next.js dev-mode lazy-compile delay on first hit.
      await open(`${APP_URL}/sign-up`);
      await waitForSelector("input[name=password]", 20_000);

      // Native fill so React Hook Form registers the changes (evalJs injection
      // bypasses React's synthetic events and leaves the form invalid).
      await fill("input[name=email]", email);
      await fill("input[name=password]", password);
      await fill("input[name=confirmPassword]", password);

      // The consent gate (NEXT_PUBLIC_TERMS_VERSION) renders a #terms checkbox and
      // keeps submit disabled until checked. Portable to forks where consent is off.
      if ((await getCount("#terms")) > 0) {
        await check("#terms");
      }

      await click("button[type=submit]");
      await waitNetworkIdle();

      // Step 2: confirmation is OFF, so the session is established immediately and
      // the form redirects into the app. This is a multi-step client redirect, so
      // poll for the final URL instead of reading location after a fixed settle.
      const location = await waitForUrlContains("/portal/dashboard");
      expect(location.startsWith("/portal/dashboard")).toBe(true);

      // Step 3: capture the userId via admin lookup (the user was created through
      // the UI, not admin, so look it up by email) for the RPC check + cleanup.
      const { data: userLookup } = await adminClient.auth.admin.listUsers();
      const createdUser = userLookup?.users?.find((u: User) => u.email === email);
      expect(createdUser, "signed-up user should exist in auth.users").toBeTruthy();
      if (createdUser) createdUserId = createdUser.id;

      // Step 4: the welcome chain fires client-side (sign-up-form.tsx `if (data.session)`
      // -> POST /api/auth/post-signup-email -> log_email). Poll has_welcome_email for the
      // logged row. This is the robust signal (NOT Mailpit; see file header).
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
      expect(welcomeSent, "welcome email should be logged after direct-entry signup").toBe(true);
    },
    E2E_TEST_TIMEOUT_MS,
  );
});
