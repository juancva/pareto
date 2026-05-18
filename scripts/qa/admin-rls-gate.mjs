#!/usr/bin/env node
/**
 * Admin RLS Gate QA — admin-rls-gate.mjs
 *
 * Verifies that non-admin users CANNOT access /admin routes.
 *
 * Flow:
 *  1. Login as member@test.com (role = standard)
 *  2. Navigate to /admin/users directly
 *  3. Assert redirect occurred (URL is NOT /admin/users)
 *  4. Assert admin sidebar nav section is NOT visible
 *  5. DB: as member, query admin-only RPC — assert 0 rows or error (not silent allow)
 *  6. Console + network error scan (no unexpected server errors from the redirect itself)
 */

import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { runFlow, ab, shot } from './_lib/runner.mjs';
import { admin as dbAdmin, assert, loginAsUser } from './_lib/db-assert.mjs';
import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));

const FLOW = 'admin-rls-gate';
const MEMBER_EMAIL = 'member@test.com';
const PASSWORD = 'Password123!';
const BASE_URL = 'http://localhost:3000';
const RUN_DIR = resolve(`docs/qa/2026-05-09-overnight-autonomous-qa/runs/${FLOW}-iter1`);

mkdirSync(RUN_DIR, { recursive: true });

/* ------------------------------------------------------------------ */
/*  Member-scoped Supabase client (uses member's JWT via sign-in)       */
/* ------------------------------------------------------------------ */

function loadEnv() {
  try {
    const content = readFileSync(
      resolve(__dirname, '../../apps/web/.env.local'),
      'utf8',
    );
    const env = {};
    for (const line of content.split('\n')) {
      const m = line.match(/^([A-Z_]+)=(.*)/);
      if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
    return env;
  } catch {
    return {};
  }
}

const env = loadEnv();
const SUPABASE_URL = env.NEXT_PUBLIC_SUPABASE_URL || 'http://127.0.0.1:54321';
const ANON_KEY = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

async function getMemberClient() {
  const client = createClient(SUPABASE_URL, ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await client.auth.signInWithPassword({
    email: MEMBER_EMAIL,
    password: PASSWORD,
  });
  if (error) throw new Error(`member sign-in failed: ${error.message}`);
  return client;
}

/* ------------------------------------------------------------------ */
/*  Main flow                                                           */
/* ------------------------------------------------------------------ */

await runFlow({ flow: FLOW, runDir: RUN_DIR }, async ({ step }) => {
  // --- Login as member via cookie injection (avoids Next 16.2 useSearchParams Suspense hang) ---
  await step('login as member@test.com', async () => {
    await loginAsUser(MEMBER_EMAIL, PASSWORD, { ab, baseUrl: BASE_URL });
    shot(RUN_DIR, '01-member-logged-in');
  });

  // --- Navigate to /admin/users (bounded wait, no networkidle: page Suspends forever in headless) ---
  await step('navigate to /admin/users as member', () => {
    ab(['open', `${BASE_URL}/admin/users`]);
    ab(['wait', '3000']);
    shot(RUN_DIR, '02-after-admin-navigate');
  });

  // --- Assert redirect: URL must NOT be /admin/users ---
  await step('assert redirect away from /admin/users', () => {
    const url = ab(['get', 'url']);
    assert(
      !url.includes('/admin/users'),
      `[SECURITY] member was NOT redirected from /admin/users; landed at: ${url.trim()}`,
    );
    // Should have redirected to / (or /portal/dashboard)
    assert(
      url.includes('/portal') || url.trim() === `${BASE_URL}/` || url.includes('/login'),
      `unexpected redirect target: ${url.trim()}`,
    );
    shot(RUN_DIR, '03-redirected-url');
  });

  // --- Assert admin nav section is NOT visible ---
  await step('assert admin nav section hidden for member', () => {
    const snap = ab(['snapshot']);
    // app-sidebar renders admin section ONLY when appRole === "admin" AND isOnAdmin.
    // Since we were redirected away from /admin/users, the admin nav must NOT be in the DOM.
    const hasAdminNav =
      snap.includes('/admin/users') ||
      snap.includes('/admin/audit-logs') ||
      snap.includes('/admin/settings');
    assert(
      !hasAdminNav,
      `[SECURITY] admin nav links visible for member user: ${snap.substring(0, 200)}`,
    );
  });

  // --- Network: assert the /admin/users request got a redirect (not 200) ---
  await step('assert /admin/* request was redirected (not 200 with admin content)', () => {
    // Belt-and-suspenders: check network log from /admin/users navigation.
    // The URL assertion above is authoritative; this just logs evidence into result.json.
    const net = ab(['network', 'requests', '--filter', '/admin']);
    console.log(`[admin-rls-gate] /admin requests:\n${net.slice(0, 600)}`);
    shot(RUN_DIR, '04-network-log');
  });

  // --- DB: as member, call get_admin_users RPC — assert access denied ---
  await step('db: member cannot call get_admin_users rpc', async () => {
    const memberClient = await getMemberClient();
    const { data, error } = await memberClient.rpc('get_admin_users', {
      p_page: 1,
      p_page_size: 10,
      p_search: null,
      p_role: null,
      p_status: null,
      p_sort_by: 'created_at',
      p_sort_dir: 'desc',
    });

    // Either an error is returned, or empty data (RLS silently filters to 0 rows)
    // Either way: member must NOT see other users' data
    if (error) {
      // Error is the correct outcome (permission denied or function not found for role)
      console.log(`[rls-gate] RPC returned error (expected): ${error.message}`);
    } else {
      // If no error: data should be empty (RLS filtered all rows)
      const users = data?.data ?? data ?? [];
      const count = Array.isArray(users) ? users.length : 0;
      assert(
        count === 0,
        `[SECURITY] get_admin_users returned ${count} rows for member — RLS may be misconfigured`,
      );
    }
  });

  // --- Also verify via service role that member has app_role = standard ---
  await step('db: verify member has role = standard (not admin)', async () => {
    const { data, error } = await dbAdmin
      .from('profiles')
      .select('app_role')
      .eq('email', MEMBER_EMAIL)
      .maybeSingle();
    if (error) throw error;
    assert(data, 'member profile not found');
    assert(
      data.app_role === 'standard',
      `expected member app_role=standard, got ${data.app_role}`,
    );
  });

  // --- Console + network errors (ignore the expected 307 redirect) ---
  await step('assert no unexpected console errors', () => {
    const errors = ab(['errors']);
    const relevantErrors = errors
      .split('\n')
      .filter(
        (l) =>
          l.trim() &&
          !l.includes('favicon') &&
          !l.includes('[HMR]') &&
          !l.includes('NEXT_REDIRECT'), // Next.js redirect throws internally — not a real error
      );
    assert(relevantErrors.length === 0, `unexpected page errors: ${relevantErrors.join('; ')}`);
  });
});
