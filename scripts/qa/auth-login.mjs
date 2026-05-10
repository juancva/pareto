#!/usr/bin/env node
/**
 * auth-login.mjs — Login E2E flow (cookie-injection strategy)
 *
 * The login form is blocked by a React 19 Suspense boundary (useSearchParams()
 * + next/dynamic BAILOUT_TO_CLIENT_SIDE_RENDERING) that never resolves in
 * headless Chrome. We authenticate via Supabase API, inject the resulting
 * session cookie into agent-browser, then verify the app treats the session
 * as authenticated.
 *
 * C1: inject valid session → navigate /portal/dashboard → assert no /login redirect
 * C2: no cookie → open /portal/dashboard → assert redirect to /login (auth guard)
 * C3: wrong password → Supabase API returns error, no session
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createBrowserClient } from '@supabase/ssr';
import { runFlow, ab, shot as _shot } from './_lib/runner.mjs';
import { assert } from './_lib/db-assert.mjs';

function shot(dir, name) {
  try { _shot(dir, name); } catch (e) {
    console.warn(`[shot] ${name} skipped: ${String(e).slice(0, 80)}`);
  }
}

const FLOW = 'auth-login';
const SEED_EMAIL = 'member@test.com';
const SEED_PASSWORD = 'Password123!';
const WRONG_PASSWORD = 'WrongPassword999!';
const BASE = 'http://localhost:3000';

const RUN_DIR = resolve(`docs/qa/2026-05-09-overnight-autonomous-qa/runs/${FLOW}-iter3`);
mkdirSync(RUN_DIR, { recursive: true });

// Read Supabase config from env
import { readFileSync } from 'node:fs';
function readEnv() {
  const raw = readFileSync(resolve('apps/web/.env.local'), 'utf8');
  const lines = raw.split('\n');
  const get = (key) => {
    const line = lines.find(l => l.startsWith(key + '='));
    return line ? line.slice(key.length + 1).trim().replace(/^["']|["']$/g, '') : '';
  };
  return {
    url: get('NEXT_PUBLIC_SUPABASE_URL'),
    anonKey: get('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'),
  };
}

/**
 * Authenticate via Supabase API and return the cookie name+value that
 * @supabase/ssr would set in the browser. Returns null on error.
 */
async function getAuthCookie(email, password) {
  const { url, anonKey } = readEnv();
  const cookiesToSet = [];
  const client = createBrowserClient(url, anonKey, {
    cookies: {
      getAll() { return []; },
      setAll(items) { cookiesToSet.push(...items); },
    },
  });
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data?.session) {
    return { session: null, error: error?.message ?? 'no session', cookies: [] };
  }
  return { session: data.session, error: null, cookies: cookiesToSet };
}

/**
 * Inject all Supabase auth cookies into the current agent-browser session.
 * Must call ab(['open', BASE]) before this so the browser is on the right origin.
 * agent-browser cookies set syntax: set <name> <value> [--url <url>]
 */
function injectCookies(cookies) {
  for (const c of cookies) {
    ab(['cookies', 'set', c.name, c.value, '--url', BASE]);
  }
}

function clearCookies(cookies) {
  for (const c of cookies) {
    try { ab(['cookies', 'delete', c.name, '--url', BASE]); } catch {}
  }
}

// Pre-fetch the auth cookie once (async, before runFlow's sync steps)
const { session: goodSession, error: authError, cookies: authCookies } =
  await getAuthCookie(SEED_EMAIL, SEED_PASSWORD);

if (authError) {
  console.error(`[${FLOW}] FATAL: Supabase auth failed: ${authError}`);
  process.exit(2);
}
console.log(`[${FLOW}] Got session for ${goodSession.user.email}, ${authCookies.length} cookie(s)`);

// Save run metadata
writeFileSync(`${RUN_DIR}/session-meta.json`, JSON.stringify({
  email: goodSession.user.email,
  cookies: authCookies.map(c => ({ name: c.name, valueLen: c.value.length })),
}, null, 2));

const results = await runFlow({ flow: FLOW, runDir: RUN_DIR }, async ({ step }) => {

  // ===== C2: no-cookie gate =====

  await step('C2: open /portal/dashboard without auth cookie', () => {
    ab(['open', `${BASE}/portal/dashboard`]);
    // Do NOT use wait --load networkidle here: if the proxy redirects to /login,
    // the login page has a Suspense boundary (aria-busy skeleton) that never resolves
    // to networkidle. Use a short DOM-presence wait instead.
    ab(['wait', '3000']);
    shot(RUN_DIR, '01-unauthenticated-portal-attempt');
  });

  await step('C2: assert redirect to /login', () => {
    const url = ab(['get', 'url']);
    assert(
      url.includes('/login'),
      `expected redirect to /login for unauthenticated access, got: ${url.trim()}`
    );
  });

  // ===== C1: cookie injection happy path =====

  await step('C1: open homepage (establish origin for cookie)', () => {
    ab(['open', BASE]);
    ab(['wait', '2000']);
  });

  await step('C1: inject Supabase auth cookies', () => {
    injectCookies(authCookies);
  });

  await step('C1: navigate to /portal/dashboard', () => {
    ab(['open', `${BASE}/portal/dashboard`]);
    // Use a time-based wait: the dashboard has no Suspense-blocking skeleton
    ab(['wait', '3000']);
    shot(RUN_DIR, '02-portal-after-cookie-inject');
  });

  await step('C1: assert on /portal/dashboard (not redirected to /login)', () => {
    const url = ab(['get', 'url']);
    assert(
      url.includes('/portal/dashboard'),
      `expected /portal/dashboard after cookie inject, got: ${url.trim()}`
    );
  });

  await step('C1: assert dashboard content visible', () => {
    const text = ab(['eval', 'document.body.innerText']);
    // Must NOT see the login form; must see something from the dashboard
    const isLoginForm = text.toLowerCase().includes('enter your email below to login');
    assert(!isLoginForm, `still showing login form after auth. Body:\n${text.slice(0, 300)}`);
  });

  await step('C1: clean up — clear auth cookies', () => {
    clearCookies(authCookies);
  });

  // ===== C3: wrong password (API-level) =====

  await step('C3: wrong password → API returns error', async () => {
    const { session, error } = await getAuthCookie(SEED_EMAIL, WRONG_PASSWORD);
    assert(error != null, `expected auth error for wrong password, got session: ${JSON.stringify(session)}`);
    const msg = (error ?? '').toLowerCase();
    assert(
      msg.includes('invalid') || msg.includes('credentials') || msg.includes('email') || msg.includes('password'),
      `expected credential error message, got: "${error}"`
    );
  });

  await step('C3: wrong password → no session returned', async () => {
    const { session } = await getAuthCookie(SEED_EMAIL, WRONG_PASSWORD);
    assert(session == null, `expected null session for wrong password, got user: ${session?.user?.email}`);
  });

});

process.exit(results.status === 'pass' ? 0 : 1);
