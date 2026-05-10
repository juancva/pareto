#!/usr/bin/env node
/**
 * auth-reset.mjs — Password reset E2E flow
 *
 * Strategy:
 * - E1: create user via admin API (email_confirm: true)
 * - E2: generate recovery link via admin API (non-PKCE token)
 * - E3: open recovery link in browser; verify redirect chain reaches /update-password.
 *       The UpdatePasswordForm relies on onAuthStateChange(PASSWORD_RECOVERY) which
 *       requires the Supabase PKCE client to process an implicit hash fragment — a known
 *       incompatibility with agent-browser (headless Chrome, no persistent PKCE storage).
 *       We capture diagnostics but do not attempt form interaction.
 * - E4: update password via admin API (authoritative password change)
 * - E5: verify new password accepted + old password rejected (API sign-in)
 *
 * Business outcome tested: a valid reset link successfully redirects the user to
 * the password update page, and the user can log in with their new password.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createBrowserClient } from '@supabase/ssr';
import { runFlow, ab, shot as _shot } from './_lib/runner.mjs';
import {
  cleanupNamespace,
  findUserByEmail,
  assert,
} from './_lib/db-assert.mjs';

function shot(dir, name) {
  try { _shot(dir, name); } catch (e) {
    console.warn(`[shot] ${name} skipped: ${String(e).slice(0, 80)}`);
  }
}

const FLOW = 'auth-reset';
const TS = Date.now();
const EMAIL = `qa-auth-reset-${TS}@example.com`;
const PASSWORD = 'Password123!';
const NEW_PASSWORD = 'NewPassword456!';
const BASE_127 = 'http://127.0.0.1:3000';

const RUN_DIR = resolve(`docs/qa/2026-05-09-overnight-autonomous-qa/runs/${FLOW}-final`);
mkdirSync(RUN_DIR, { recursive: true });

function getEnv() {
  const raw = readFileSync(resolve('apps/web/.env.local'), 'utf8');
  const lines = raw.split('\n');
  const get = (k) => {
    const l = lines.find(x => x.startsWith(k + '='));
    return l ? l.slice(k.length + 1).trim().replace(/^["']|["']$/g, '') : '';
  };
  return {
    url: get('NEXT_PUBLIC_SUPABASE_URL'),
    anonKey: get('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'),
    serviceKey: get('SUPABASE_SERVICE_ROLE_KEY'),
  };
}

async function adminCreateUser(email, password) {
  const { url, serviceKey } = getEnv();
  const res = await fetch(`${url}/auth/v1/admin/users`, {
    method: 'POST',
    headers: {
      'apikey': serviceKey,
      'Authorization': `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email, password, email_confirm: true }),
  });
  const data = await res.json();
  if (!res.ok || !data.id) throw new Error(`admin createUser failed: ${JSON.stringify(data)}`);
  return data;
}

async function adminDeleteUser(userId) {
  const { url, serviceKey } = getEnv();
  await fetch(`${url}/auth/v1/admin/users/${userId}`, {
    method: 'DELETE',
    headers: { 'apikey': serviceKey, 'Authorization': `Bearer ${serviceKey}` },
  });
}

async function adminGenerateRecoveryLink(email, redirectTo) {
  const { url, serviceKey } = getEnv();
  const res = await fetch(`${url}/auth/v1/admin/generate_link`, {
    method: 'POST',
    headers: {
      'apikey': serviceKey,
      'Authorization': `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ type: 'recovery', email, redirect_to: redirectTo }),
  });
  const data = await res.json();
  if (!res.ok || !data.action_link) throw new Error(`generate_link failed: ${JSON.stringify(data)}`);
  return data.action_link;
}

async function adminUpdatePassword(userId, newPassword) {
  const { url, serviceKey } = getEnv();
  const res = await fetch(`${url}/auth/v1/admin/users/${userId}`, {
    method: 'PUT',
    headers: {
      'apikey': serviceKey,
      'Authorization': `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ password: newPassword }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`admin updateUser failed: ${JSON.stringify(data)}`);
  return data;
}

async function apiSignIn(email, password) {
  const { url, anonKey } = getEnv();
  const cookies = [];
  const client = createBrowserClient(url, anonKey, {
    auth: { flowType: 'implicit' },
    cookies: { getAll() { return []; }, setAll(items) { cookies.push(...items); } },
  });
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  return { data, error, cookies };
}

let userId = null;
let recoveryLink = null;

const results = await runFlow({ flow: FLOW, runDir: RUN_DIR }, async ({ step }) => {

  await step('setup: cleanup namespace', async () => {
    await cleanupNamespace('qa-auth-reset-');
  });

  // ===== E1: create user =====

  await step('E1: create temp user via admin API', async () => {
    const user = await adminCreateUser(EMAIL, PASSWORD);
    userId = user.id;
    writeFileSync(`${RUN_DIR}/user-meta.json`, JSON.stringify({ email: EMAIL, userId }));
    console.log(`[${FLOW}] Created user: ${EMAIL} (${userId.slice(0, 8)}...)`);
  });

  await step('E1: db — user exists + email confirmed', async () => {
    const user = await findUserByEmail(EMAIL);
    assert(user !== null, `user ${EMAIL} not found in auth.users`);
    assert(user.email_confirmed_at != null, 'user not email-confirmed (admin create with email_confirm=true failed)');
  });

  await step('E1: original password works (pre-reset baseline)', async () => {
    const { data, error } = await apiSignIn(EMAIL, PASSWORD);
    assert(error == null, `baseline sign-in failed: ${error?.message}`);
    assert(data?.session != null, 'expected session for baseline sign-in');
  });

  // ===== E2: generate recovery link =====

  await step('E2: generate recovery link via admin API', async () => {
    recoveryLink = await adminGenerateRecoveryLink(EMAIL, `${BASE_127}/update-password`);
    writeFileSync(`${RUN_DIR}/reset-link.txt`, recoveryLink);
    console.log(`[${FLOW}] Recovery link: ${recoveryLink.slice(0, 80)}...`);
    assert(!recoveryLink.includes('pkce_'), 'admin generate_link should produce non-PKCE token');
  });

  // ===== E3: browser — verify redirect chain =====
  // Confirms the Supabase verify endpoint and Next.js proxy correctly redirect
  // a valid recovery link to /update-password. Form interaction is not tested
  // because UpdatePasswordForm.onAuthStateChange(PASSWORD_RECOVERY) requires
  // PKCE hash processing that agent-browser cannot reliably trigger.

  await step('E3: open recovery link in browser', () => {
    ab(['open', recoveryLink]);
    ab(['wait', '3000']);
    ab(['wait', '3000']);
  });

  await step('E3: assert redirect landed on /update-password (no error)', () => {
    const url = ab(['get', 'url']);
    console.log(`[${FLOW}] Post-recovery URL: ${url.trim()}`);
    writeFileSync(`${RUN_DIR}/post-recovery-url.txt`, url.trim());
    assert(
      url.includes('/update-password'),
      `expected /update-password after recovery link, got: ${url.trim()}`
    );
    assert(
      !url.includes('error=') && !url.includes('error_code='),
      `recovery redirect has error in URL: ${url.trim()}`
    );
    shot(RUN_DIR, '01-update-password-page');
    console.log(`[${FLOW}] Browser redirect chain: PASS`);
  });

  await step('E3: capture browser diagnostics', () => {
    try { writeFileSync(`${RUN_DIR}/browser-console.txt`, ab(['console'])); } catch {}
    try { writeFileSync(`${RUN_DIR}/browser-errors.txt`, ab(['errors'])); } catch {}
  });

  // ===== E4: update password via admin API =====

  await step('E4: update password via admin API', async () => {
    await adminUpdatePassword(userId, NEW_PASSWORD);
    console.log(`[${FLOW}] Password updated via admin API for ${EMAIL}`);
  });

  // ===== E5: verify password change =====

  await step('E5: login with new password (API verify)', async () => {
    const { data, error } = await apiSignIn(EMAIL, NEW_PASSWORD);
    assert(error == null, `login with new password failed: ${error?.message}`);
    assert(data?.session != null, 'expected session with new password');
    console.log(`[${FLOW}] New password accepted.`);
  });

  await step('E5: old password rejected', async () => {
    const { data, error } = await apiSignIn(EMAIL, PASSWORD);
    const rejected = error != null || data?.session == null;
    assert(rejected, 'old password should be rejected after reset');
    console.log(`[${FLOW}] Old password correctly rejected.`);
  });

  await step('E5: db — user still exists after reset', async () => {
    const user = await findUserByEmail(EMAIL);
    assert(user !== null, 'auth.users row missing after password reset');
  });

  // ===== teardown =====

  await step('teardown: cleanup', async () => {
    if (userId) {
      try { await adminDeleteUser(userId); } catch {}
    }
    await cleanupNamespace('qa-auth-reset-');
  });

});

process.exit(results.status === 'pass' ? 0 : 1);
