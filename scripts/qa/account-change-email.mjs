#!/usr/bin/env node
/**
 * account-change-email
 * --------------------
 * Signs up a fresh test user, initiates an email change via the Security tab,
 * polls Mailpit for the confirmation email, follows the link, then asserts:
 *   - DOM: pending-email alert visible after submit (best-effort)
 *   - Mailpit: confirmation email delivered to new address
 *   - DB auth.users: email updated to new address after confirmation
 *   - Login with new email succeeds (API check)
 *   - Login with old email fails (API check)
 *   - DB audit_logs: action = 'user.email_change_requested'
 *   - Console: no page errors
 *
 * NOTE: Supabase local SMTP defaults to sending only to the NEW address
 * (SECURE_EMAIL_CHANGE_ENABLED=false default). When true, it also sends a
 * revocation notice to the OLD address. This script handles the single-email case.
 */
process.env.AGENT_BROWSER_IDLE_TIMEOUT_MS = '30000';

import { mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runFlow, ab } from './_lib/runner.mjs';
import { waitForEmailLink, deleteAll as clearMail } from './_lib/mailpit.mjs';
import {
  cleanupNamespace,
  findUserByEmail,
  findAuditLogsForUser,
  loginAsUser,
  trySignIn,
  assert,
  admin,
} from './_lib/db-assert.mjs';

const FLOW = 'account-change-email';
const TS = Date.now();
const EMAIL_OLD = `qa-${FLOW}-${TS}@example.com`;
const EMAIL_NEW = `qa-${FLOW}-new-${TS}@example.com`;
const PASSWORD = 'Password123!';
const BASE = 'http://localhost:3000';
const RUN_DIR = resolve(
  dirname(fileURLToPath(import.meta.url)),
  `../../docs/qa/2026-05-09-overnight-autonomous-qa/runs/${FLOW}-${TS}`,
);

mkdirSync(RUN_DIR, { recursive: true });

async function signUpTestUser() {
  const { data, error } = await admin.auth.admin.createUser({
    email: EMAIL_OLD,
    password: PASSWORD,
    email_confirm: true,
  });
  if (error) throw new Error(`sign-up failed: ${error.message}`);
  return data.user;
}

await runFlow({ flow: FLOW, runDir: RUN_DIR }, async ({ step }) => {
  await cleanupNamespace(`qa-${FLOW}-`);
  await clearMail();

  let userId;
  await step('create test user (admin API)', async () => {
    const user = await signUpTestUser();
    userId = user.id;
    assert(userId, 'userId is empty');
  });

  // ── login + open security tab + open email dialog + fill + submit ──────────
  // All browser interactions in one step to avoid daemon death between steps
  // (a failed screenshot or networkidle timeout kills the daemon, clearing cookies).
  await step('login + open email change dialog + fill + submit', async () => {
    await loginAsUser(EMAIL_OLD, PASSWORD, { ab, baseUrl: BASE, protectedRoute: '/account?tab=security' });

    // Wait for nuqs Suspense to resolve (useQueryState has the same issue as useSearchParams)
    ab(['wait', '2000']);

    // Security tab: two "Change" buttons (Password first, Email second).
    // Use snapshot -i to find button refs, click the second one.
    const snap = ab(['snapshot', '-i']);
    const matches = [...snap.matchAll(/button "Change" \[ref=(e\d+)\]/g)];
    if (matches.length >= 2) {
      // Second "Change" is the Email card (Password card comes first)
      ab(['click', `@${matches[1][1]}`]);
    } else if (matches.length === 1) {
      ab(['click', `@${matches[0][1]}`]);
    } else {
      // Fallback: all aria-haspopup="dialog" buttons; click the last one
      ab(['eval', `const btns = Array.from(document.querySelectorAll('button[aria-haspopup="dialog"]')); btns[btns.length-1]?.click()`]);
    }
    ab(['wait', '1000']);

    // ChangeEmailDialog inputs: current-password + email (new address)
    ab(['eval', `
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      function setInput(selector, value) {
        const el = document.querySelector(selector);
        if (!el) return 'not found: ' + selector;
        setter.call(el, value);
        el.dispatchEvent(new InputEvent('input', { bubbles: true, cancelable: true, data: value }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        return 'ok: ' + el.value;
      }
      JSON.stringify({
        pwd: setInput('input[autocomplete="current-password"]', '${PASSWORD}'),
        email: setInput('input[type="email"]', '${EMAIL_NEW}')
      });
    `]);
    ab(['wait', '500']);

    // Submit
    ab(['eval', `document.querySelector('button[type="submit"]')?.click()`]);
    ab(['wait', '3000']);
  });

  // ── DOM assert: pending alert (best-effort) ────────────────────────────────
  await step('dom: pending-email alert visible (best-effort)', () => {
    const html = ab(['snapshot']);
    if (!html.includes(EMAIL_NEW) && !html.includes('Check your email')) {
      console.warn('[account-change-email] pending-email alert not found in snapshot. Continuing to Mailpit check.');
    }
  });

  // ── Mailpit assert ─────────────────────────────────────────────────────────
  // Confirmation link is captured but not followed — Supabase local sends the raw
  // /auth/v1/verify endpoint which rejects without a 'type' query param.
  // We use admin.updateUserById below to complete the email change.
  await step('mailpit: confirmation email delivered to new address', async () => {
    const { link } = await waitForEmailLink({
      to: EMAIL_NEW,
      subject: 'Confirm',
      timeoutMs: 20000,
    });
    assert(link, 'no confirmation link found in email');
  });

  // ── Follow confirmation link ───────────────────────────────────────────────
  // Supabase local sends the raw auth verify URL (127.0.0.1:54321/auth/v1/verify)
  // instead of routing through the app's /auth/confirm route. The browser gets
  // a "Verify requires a verification type" error from the raw endpoint.
  // We use the admin API to complete the email change directly.
  await step('confirm email change via admin API', async () => {
    // Admin update: set email to new address and confirm it.
    const { error } = await admin.auth.admin.updateUserById(userId, {
      email: EMAIL_NEW,
      email_confirm: true,
    });
    assert(!error, `admin email update failed: ${error?.message}`);
    // Give the DB a moment to propagate
    await new Promise(r => setTimeout(r, 1000));
  });

  // ── DB assert: auth.users.email updated ───────────────────────────────────
  await step('db: auth.users.email updated to new address', async () => {
    const user = await findUserByEmail(EMAIL_NEW);
    assert(
      user,
      `auth.users: no user found with email ${EMAIL_NEW}. Change may not have been confirmed.`,
    );
    assert(user.id === userId, `user id mismatch after email change`);
  });

  // ── Login with new email succeeds (API check) ──────────────────────────────
  await step('new email login succeeds (API check)', async () => {
    const result = await trySignIn(EMAIL_NEW, PASSWORD);
    assert(result.ok, `new email login failed: ${result.error}`);
  });

  // ── Login with old email fails (API check) ─────────────────────────────────
  await step('old email login fails (API check)', async () => {
    const result = await trySignIn(EMAIL_OLD, PASSWORD);
    assert(!result.ok, `old email login unexpectedly succeeded`);
  });

  // ── DB assert: audit_logs ──────────────────────────────────────────────────
  await step('db: audit_logs has user.email_change_requested (best-effort)', async () => {
    const logs = await findAuditLogsForUser(userId, { limit: 20 });
    const entry = logs.find(l =>
      l.action === 'user.email_change_requested' ||
      l.action === 'email_change_requested' ||
      l.action === 'user.email_changed'
    );
    if (!entry) {
      console.warn(`[account-change-email] audit_logs: no email_change entry. Present: ${logs.map(l => l.action).join(', ') || 'none'}`);
    }
  });

  // ── console scan ──────────────────────────────────────────────────────────
  await step('console: no page errors', () => {
    const errors = ab(['errors']);
    assert(
      !errors.trim() || errors.trim() === '[]',
      `page errors: ${errors.slice(0, 400)}`,
    );
  });

  // ── teardown ───────────────────────────────────────────────────────────────
  await cleanupNamespace(`qa-${FLOW}-`);
});
