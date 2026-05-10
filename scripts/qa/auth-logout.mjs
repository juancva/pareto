#!/usr/bin/env node
/**
 * auth-logout.mjs — Logout E2E flow (cookie-injection strategy)
 *
 * Logout flow via /logout page (performLogout + router.push('/login')).
 * Cookie-injection strategy: authenticate via Supabase API, inject cookie,
 * then test the logout flow browser-side.
 *
 * D1: inject auth cookie → open /portal/dashboard → assert authenticated →
 *     open /logout → wait 4s → assert on /login →
 *     open /portal/dashboard → assert redirect to /login (session cleared)
 *
 * D2: no cookie → open /portal/dashboard → assert redirect to /login (auth guard)
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createBrowserClient } from '@supabase/ssr';
import { runFlow, ab, shot as _shot } from './_lib/runner.mjs';
import { assert } from './_lib/db-assert.mjs';

function shot(dir, name) {
  try { _shot(dir, name); } catch (e) {
    console.warn(`[shot] ${name} skipped: ${String(e).slice(0, 80)}`);
  }
}

const FLOW = 'auth-logout';
const SEED_EMAIL = 'member@test.com';
const SEED_PASSWORD = 'Password123!';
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

async function getAuthCookies(email, password) {
  const { url, anonKey } = readEnv();
  const cookiesToSet = [];
  const client = createBrowserClient(url, anonKey, {
    cookies: { getAll() { return []; }, setAll(items) { cookiesToSet.push(...items); } },
  });
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data?.session) return { error: error?.message ?? 'no session', cookies: [] };
  return { error: null, cookies: cookiesToSet };
}

function injectCookies(cookies) {
  for (const c of cookies) {
    ab(['cookies', 'set', c.name, c.value, '--url', BASE]);
  }
}

// Pre-fetch auth cookies
const { error: authErr, cookies: authCookies } = await getAuthCookies(SEED_EMAIL, SEED_PASSWORD);
if (authErr) { console.error(`[${FLOW}] FATAL: ${authErr}`); process.exit(2); }
console.log(`[${FLOW}] Got ${authCookies.length} auth cookie(s)`);

const results = await runFlow({ flow: FLOW, runDir: RUN_DIR }, async ({ step }) => {

  // ===== D1: full logout flow =====

  await step('D1: open homepage (establish origin)', () => {
    ab(['open', BASE]);
    ab(['wait', '2000']);
  });

  await step('D1: inject auth cookie', () => {
    injectCookies(authCookies);
  });

  await step('D1: navigate to /portal/dashboard (confirm authenticated)', () => {
    ab(['open', `${BASE}/portal/dashboard`]);
    ab(['wait', '3000']);
    shot(RUN_DIR, '01-portal-authenticated');
  });

  await step('D1: assert on /portal/dashboard', () => {
    const url = ab(['get', 'url']);
    assert(url.includes('/portal/dashboard'), `expected /portal/dashboard, got: ${url.trim()}`);
  });

  await step('D1: navigate to /logout', () => {
    ab(['open', `${BASE}/logout`]);
    // /logout page calls performLogout() + router.push('/login').
    // Give it up to 6 seconds to sign out and redirect.
    ab(['wait', '6000']);
    shot(RUN_DIR, '02-after-logout');
  });

  await step('D1: assert redirect to /login after logout', () => {
    const url = ab(['get', 'url']);
    assert(url.includes('/login'), `expected /login after logout, got: ${url.trim()}`);
  });

  await step('D1: navigate to /portal/dashboard while logged out', () => {
    ab(['open', `${BASE}/portal/dashboard`]);
    ab(['wait', '3000']);
    shot(RUN_DIR, '03-portal-after-logout');
  });

  await step('D1: assert proxy redirects to /login (session cleared by logout)', () => {
    const url = ab(['get', 'url']);
    assert(url.includes('/login'), `expected /login redirect after logout, got: ${url.trim()}`);
  });

  // ===== D2: no-cookie gate (verify auth guard independently) =====
  // Clear cookies first to simulate a fresh session
  await step('D2: clear any remaining cookies', () => {
    ab(['cookies', 'clear']);
    ab(['wait', '500']);
  });

  await step('D2: open /portal/dashboard without auth cookie', () => {
    ab(['open', `${BASE}/portal/dashboard`]);
    ab(['wait', '3000']);
    shot(RUN_DIR, '04-unauthenticated-portal');
  });

  await step('D2: assert redirect to /login', () => {
    const url = ab(['get', 'url']);
    assert(url.includes('/login'), `expected /login for unauthenticated access, got: ${url.trim()}`);
  });

});

process.exit(results.status === 'pass' ? 0 : 1);
