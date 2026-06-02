/**
 * Account email-change E2E suite (TC011 coverage gap).
 *
 * @priority P0 - broken email change = users locked into a stale/compromised address
 * @type E2E (real local Supabase + real dev server + Mailpit + agent-browser)
 * @gate process.env.E2E === "1"
 * @runtime ~30-40s (login + dialog + GoTrue SMTP + Mailpit poll + confirm link)
 * @pre-req
 *   1. `pnpm supabase:start` (GoTrue on http://127.0.0.1:54321, Mailpit on http://127.0.0.1:54324)
 *   2. `pnpm dev` (Next.js on http://localhost:3000)
 *   3. `agent-browser` CLI on PATH (v0.22+)
 *
 * Run:
 *   E2E=1 pnpm --filter @pareto/web test:e2e
 *
 * What this covers (per ADR-0109, the email-link happy-path is the execution
 * layer's job, not TestSprite):
 *   - A logged-in user opens account security and requests an email change via
 *     the ChangeEmailDialog (re-auth with current password, then updateUser({email})).
 *   - GoTrue emits a "Confirm your new email" message that Mailpit captures.
 *     NOTE (post ADR-0126): GoTrue no longer sends this over SMTP directly. The
 *     send_email hook delegates to the send-email-hook Edge Function, which routes
 *     to Mailpit only when LOCAL_EMAIL_CAPTURE=true (config read from
 *     supabase/functions/.env at runtime, NOT the shell env).
 *   - Following the confirmation link applies the change. The user's email is now
 *     the new address (verified via admin lookup).
 *
 * CI STATUS (2026-06-02): this spec PASSES locally (Mac/Docker Desktop) but FAILS
 * on the GitHub Actions ubuntu runner: the email never reaches Mailpit. It is gated
 * non-blocking (continue-on-error) in .github/workflows/web-ci.yml. Investigated via
 * /debug; three fixes landed and were necessary but not sufficient in CI:
 *   1. SEND_EMAIL_HOOK_SECRET placeholder so `supabase start` boots (web-ci.yml env).
 *   2. MAILPIT_PORT override + target the inbucket container by name (host.docker.internal
 *      is Docker-Desktop-only; it does not resolve inside a container on Linux Engine).
 *   3. Write supabase/functions/.env in CI so the EF reads its runtime config.
 * Still timing out after all three. Remaining unknown needs the edge-runtime container
 * logs ON the runner (not exposed in the job log) to confirm whether the EF is invoked,
 * whether it reaches the inbucket container, or whether GoTrue dispatches the hook at all.
 * Local coverage is intact; promote to blocking once the CI delivery path is closed.
 *
 * Config note (verified in supabase/config.toml): `double_confirm_changes = false`,
 * so ONLY the new address must confirm (a single link). If a fork enables
 * double_confirm_changes, this spec needs a second link from the old address.
 *
 * Observable success signal: admin.getUserById returns the NEW email after the
 * confirmation link is followed.
 */

import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  open,
  waitNetworkIdle,
  waitForSelector,
  waitForUrlContains,
  fill,
  click,
  close,
} from "./helpers/agent-browser";
import { clearMailpit, getEmailLink } from "./helpers/mailpit";
import { createAdminClient } from "./helpers/supabase-admin";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";

const RUN = requireSuiteEnv("E2E");
const APP_URL = process.env.APP_URL ?? "http://localhost:3000";

// Generous headroom: login + dialog + GoTrue SMTP + Mailpit poll + confirm redirect.
const E2E_TEST_TIMEOUT_MS = 120_000;

const RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const FIXTURE_PASSWORD = "EmailChange!2026";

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

describe.skipIf(!RUN)("Account email-change E2E (TC011)", () => {
  let createdUserId: string | null = null;

  const adminClient = createAdminClient();

  beforeAll(async () => {
    await assertAppReachable();
  });

  beforeEach(async () => {
    // Clear inbox so a stale change email from a previous run cannot satisfy the poll.
    await clearMailpit();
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
    "changes email via real confirmation link and the new address takes effect",
    async () => {
      // Step 1: provision a confirmed user (setup, not the assertion path).
      const oldEmail = `change-old-${RUN_ID}@example.com`;
      const newEmail = `change-new-${RUN_ID}@example.com`;
      const createRes = await adminClient.auth.admin.createUser({
        email: oldEmail,
        password: FIXTURE_PASSWORD,
        email_confirm: true,
      });
      if (createRes.error || !createRes.data.user) {
        throw new Error(
          `admin.createUser failed for ${oldEmail}: ${createRes.error?.message ?? "no user"}`,
        );
      }
      createdUserId = createRes.data.user.id;

      const startedAt = new Date();

      // Step 2: log in through the UI to get a real session (the dialog re-auths
      // with the current password and calls updateUser, which needs a session).
      await open(`${APP_URL}/login`);
      await waitForSelector("input[name=password]", 20_000);
      await fill("input[name=email]", oldEmail);
      await fill("input[name=password]", FIXTURE_PASSWORD);
      await click("button[type=submit]");
      await waitForUrlContains("/portal");

      // Step 3: open account security and the change-email dialog via its stable test id.
      // The account tab is a ROUTE SEGMENT (catch-all [[...tab]]), not a query param: the
      // valid URL is /portal/account/security. A ?tab=security query lands on the default
      // 'profile' tab (catch-all gets no segment -> redirect), leaving the trigger inactive.
      await open(`${APP_URL}/portal/account/security`);
      await waitForSelector('[data-testid="change-email-trigger"]', 20_000);
      await click('[data-testid="change-email-trigger"]');

      // Step 4: fill the dialog. Inputs carry name= via react-hook-form's {...field}.
      await waitForSelector("input[name=currentPassword]", 10_000);
      await fill("input[name=currentPassword]", FIXTURE_PASSWORD);
      await fill("input[name=email]", newEmail);
      await click("button[type=submit]");
      await waitNetworkIdle();

      // Step 5: GoTrue sent the "Confirm your new email" message to the NEW address.
      const confirmLink = await getEmailLink(newEmail, {
        since: startedAt,
        subjectIncludes: "Confirm your new email",
        timeoutMs: 20_000,
      });

      // Step 6: follow the link (via /confirm -> verifyOtp type=email_change).
      await open(confirmLink);
      await waitNetworkIdle();

      // Step 7: the change is applied. Poll admin for the new email (the row may
      // settle a beat after the redirect).
      let changed = false;
      for (let i = 0; i < 10; i++) {
        const { data } = await adminClient.auth.admin.getUserById(createdUserId);
        if (data?.user?.email === newEmail) {
          changed = true;
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
      expect(changed, `user email should be updated to ${newEmail}`).toBe(true);
    },
    E2E_TEST_TIMEOUT_MS,
  );
});
