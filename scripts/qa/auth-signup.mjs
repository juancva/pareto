#!/usr/bin/env node
/**
 * auth-signup.mjs — Signup E2E flow (API strategy)
 *
 * The signup form is blocked by the same React 19 Suspense issue as login.
 * We use the Supabase API directly to sign up, then verify:
 *  1. auth.users row created
 *  2. profiles row created (via trigger)
 *  3. Cookie injection → /portal/dashboard accessible (user is authenticated)
 *
 * B1: signup via API → assert DB rows → inject cookie → assert portal accessible
 * B2: duplicate email → API returns error (user already exists)
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createBrowserClient } from '@supabase/ssr';
import { runFlow, ab, shot as _shot } from './_lib/runner.mjs';
import {
  cleanupNamespace,
  findUserByEmail,
  findProfileByEmail,
  assert,
} from './_lib/db-assert.mjs';

function shot(dir, name) {
  try { _shot(dir, name); } catch (e) {
    console.warn(`[shot] ${name} skipped: ${String(e).slice(0, 80)}`);
  }
}

const FLOW = 'auth-signup';
const TS = Date.now();
const EMAIL = `qa-auth-signup-${TS}@example.com`;
const PASSWORD = 'Password123!';
const BASE = 'http://localhost:3000';

const RUN_DIR = resolve(`docs/qa/2026-05-09-overnight-autonomous-qa/runs/${FLOW}-iter2`);
mkdirSync(RUN_DIR, { recursive: true });

function readEnv() {
  const raw = readFileSync(resolve('apps/web/.env.local'), 'utf8');
  const lines = raw.split('\n');
  const get = (k) => {
    const l = lines.find(x => x.startsWith(k + '='));
    return l ? l.slice(k.length + 1).trim().replace(/^["']|["']$/g, '') : '';
  };
  return { url: get('NEXT_PUBLIC_SUPABASE_URL'), anonKey: get('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY') };
}

async function signUp(email, password) {
  const { url, anonKey } = readEnv();
  const cookiesToSet = [];
  const client = createBrowserClient(url, anonKey, {
    cookies: { getAll() { return []; }, setAll(items) { cookiesToSet.push(...items); } },
  });
  const { data, error } = await client.auth.signUp({ email, password });
  return { data, error, cookies: cookiesToSet };
}

let signupCookies = [];

const results = await runFlow({ flow: FLOW, runDir: RUN_DIR }, async ({ step }) => {

  await step('setup: cleanup namespace', async () => {
    await cleanupNamespace('qa-auth-signup-');
  });

  // ===== B1: sign up new user via API =====

  await step('B1: signup via Supabase API', async () => {
    const { data, error, cookies } = await signUp(EMAIL, PASSWORD);
    if (error) throw new Error(`signUp failed: ${error.message}`);
    // Local dev has enable_confirmations=false → session returned immediately
    assert(data?.session != null, 'expected session returned from signUp (confirmations disabled in local dev)');
    signupCookies = cookies;
    writeFileSync(`${RUN_DIR}/signup-meta.json`, JSON.stringify({
      email: data.session.user.email,
      userId: data.session.user.id,
      cookieCount: cookies.length,
    }, null, 2));
  });

  await step('B1: db — auth.users row created', async () => {
    const user = await findUserByEmail(EMAIL);
    assert(user !== null, `auth.users row not found for ${EMAIL}`);
    assert(
      user.email_confirmed_at != null,
      `email_confirmed_at is null (confirmations disabled should auto-confirm). User: ${JSON.stringify(user)}`
    );
  });

  await step('B1: db — profiles row created (via trigger)', async () => {
    const profile = await findProfileByEmail(EMAIL);
    assert(profile !== null, `profiles row not found for ${EMAIL} (trigger may have failed)`);
  });

  await step('B1: open homepage (establish origin for cookie)', () => {
    ab(['open', BASE]);
    ab(['wait', '2000']);
  });

  await step('B1: inject signup session cookie', () => {
    for (const c of signupCookies) {
      ab(['cookies', 'set', c.name, c.value, '--url', BASE]);
    }
  });

  await step('B1: navigate to /portal/dashboard', () => {
    ab(['open', `${BASE}/portal/dashboard`]);
    ab(['wait', '3000']);
    shot(RUN_DIR, '01-portal-after-signup');
  });

  await step('B1: assert on /portal/dashboard (authenticated after signup)', () => {
    const url = ab(['get', 'url']);
    assert(
      url.includes('/portal/dashboard'),
      `expected /portal/dashboard after signup cookie inject, got: ${url.trim()}`
    );
  });

  await step('B1: assert dashboard not showing login form', () => {
    const text = ab(['eval', 'document.body.innerText']);
    const isLoginForm = text.toLowerCase().includes('enter your email below to login');
    assert(!isLoginForm, `showing login form instead of dashboard. Body:\n${text.slice(0, 300)}`);
  });

  // ===== B2: duplicate email → API error =====

  await step('B2: duplicate signup → API returns error', async () => {
    const { data, error } = await signUp(EMAIL, PASSWORD);
    // Supabase returns "User already registered" or similar for duplicate email
    // Note: in some Supabase configs it returns 200 with a blank session (not an error)
    // Accept either: error present OR session is null (rate-limited / duplicate suppressed)
    const isDuplicate = error != null || data?.session == null;
    assert(
      isDuplicate,
      `expected duplicate signup to fail or return no session, got session: ${JSON.stringify(data?.session)}`
    );
  });

  // ===== teardown =====

  await step('teardown: cleanup namespace', async () => {
    await cleanupNamespace('qa-auth-signup-');
  });

});

process.exit(results.status === 'pass' ? 0 : 1);
