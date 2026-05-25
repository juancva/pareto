/**
 * Password recovery E2E suite (TC007).
 *
 * @priority P0 - broken recovery = users permanently locked out of accounts
 * @type E2E (real local Supabase + real dev server + Mailpit + agent-browser)
 * @gate process.env.E2E === "1"
 * @runtime ~25-35s (forgot-password form + GoTrue SMTP + Mailpit poll + form fill)
 * @pre-req
 *   1. `pnpm supabase:start` (GoTrue on http://127.0.0.1:54321, Mailpit on http://127.0.0.1:54324)
 *   2. `pnpm dev` (Next.js on http://localhost:3000)
 *   3. `agent-browser` CLI on PATH (v0.22+)
 *
 * Run:
 *   E2E=1 pnpm --filter @pareto/web test:e2e
 *
 * What this covers:
 *   - A confirmed user triggers forgot-password via the UI.
 *   - GoTrue sends a REAL recovery email that Mailpit captures.
 *   - The test extracts the recovery link (no generateLink shortcut -- ADR-0109).
 *   - Following the link lands on /update-password (via the /confirm route).
 *   - Setting a new password succeeds and the form shows the success state.
 *
 * Test user SETUP uses admin.createUser (email_confirm: true) because setup is
 * not the assertion path; we are testing RECOVERY, not signup. The assertion
 * path is: UI forgot-password form -> real email -> real link -> update-password
 * form -> success.
 *
 * Observable success signal: the update-password form renders a success card
 * with text "Password updated" after the new password is submitted. The form
 * also auto-redirects to /login after 3 seconds; we assert the success card
 * text before the redirect fires.
 */

import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import {
  open,
  waitNetworkIdle,
  waitForSelector,
  fill,
  click,
  evalJs,
  close,
} from "./helpers/agent-browser";
import { clearMailpit, getEmailLink } from "./helpers/mailpit";

const RUN = process.env.E2E === "1";
const APP_URL = process.env.APP_URL ?? "http://localhost:3000";
const SUPABASE_URL = process.env.SUPABASE_URL ?? "http://127.0.0.1:54321";
const SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ??
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

// Give generous headroom: forgot-password form + GoTrue SMTP + Mailpit poll +
// /confirm redirect + update-password form fill.
const E2E_TEST_TIMEOUT_MS = 90_000;

// Per-run unique suffix so concurrent or repeated runs do not collide.
const RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

// Password used when creating the fixture user.
const FIXTURE_PASSWORD = "RecoveryFixture!2026";
// New password set via the recovery flow.
const NEW_PASSWORD = "RecoveryNewPass!2026";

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

describe.skipIf(!RUN)("Password recovery E2E (TC007)", () => {
  let createdUserId: string | null = null;

  const adminClient = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  beforeAll(async () => {
    await assertAppReachable();
  });

  beforeEach(async () => {
    // Clear inbox so stale recovery emails from a previous run cannot
    // interfere with getEmailLink's poll.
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
    "resets password via real recovery email and shows success",
    async () => {
      // Step 1: provision a confirmed user. Admin createUser is the right tool
      // here: we are testing RECOVERY, not the signup flow. The user must
      // already exist and be confirmed before recovery can be triggered.
      const email = `recovery-e2e-${RUN_ID}@example.com`;
      const createRes = await adminClient.auth.admin.createUser({
        email,
        password: FIXTURE_PASSWORD,
        email_confirm: true,
      });
      if (createRes.error || !createRes.data.user) {
        throw new Error(
          `admin.createUser failed for ${email}: ${createRes.error?.message ?? "no user returned"}`,
        );
      }
      createdUserId = createRes.data.user.id;

      const startedAt = new Date();

      // Step 2: trigger forgot-password via the UI. This calls GoTrue's
      // resetPasswordForEmail which sends a real SMTP email Mailpit captures.
      // waitForSelector absorbs the Next.js dev-mode lazy-compile delay.
      await open(`${APP_URL}/forgot-password`);
      await waitForSelector("input[name=email]", 20_000);

      await fill("input[name=email]", email);
      await click("button[type=submit]");
      await waitNetworkIdle();

      // Step 3: poll Mailpit for the recovery email.
      const recoveryLink = await getEmailLink(email, {
        since: startedAt,
        subjectIncludes: "Reset",
        timeoutMs: 20_000,
      });

      // Step 4: follow the recovery link. GoTrue sends a link through the app's
      // /confirm route (?token_hash=...&type=recovery). That route calls
      // verifyOtp, establishes a session, and redirects to /update-password.
      await open(recoveryLink);
      await waitNetworkIdle();

      // Confirm we landed on the update-password page.
      const locationAfterLink = await evalJs("location.pathname");
      expect(locationAfterLink).toBe("/update-password");

      // Step 5: set a new password via the update-password form.
      // The form only renders after onAuthStateChange fires PASSWORD_RECOVERY,
      // so wait for the first password input before interacting.
      // Field names confirmed from update-password-form.tsx:
      //   PasswordFieldGroup name="password" -> input[name=password]
      //   FormField name="confirmPassword"   -> input[name=confirmPassword]
      await waitForSelector("input[name=password]", 20_000);
      await fill("input[name=password]", NEW_PASSWORD);
      await fill("input[name=confirmPassword]", NEW_PASSWORD);
      await click("button[type=submit]");
      await waitNetworkIdle();

      // Observable success: the update-password form renders a card with
      // "Password updated" text when the reset succeeds (success state in the
      // component). We check document text rather than internals.
      const bodyText = await evalJs("document.body.innerText");
      expect(bodyText).toMatch(/password.*updated|updated.*password/i);
    },
    E2E_TEST_TIMEOUT_MS,
  );
});
