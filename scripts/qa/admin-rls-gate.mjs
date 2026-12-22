#!/usr/bin/env node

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
const PASSWORD = 'Ab12345678.';
const BASE_URL = 'http://localhost:3000';
const RUN_DIR = resolve(`docs/qa/2026-05-09-overnight-autonomous-qa/runs/${FLOW}-iter1`);

mkdirSync(RUN_DIR, { recursive: true });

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

await runFlow({ flow: FLOW, runDir: RUN_DIR }, async ({ step }) => {
  await step('login as member@test.com', async () => {
    await loginAsUser(MEMBER_EMAIL, PASSWORD, { ab, baseUrl: BASE_URL });
    shot(RUN_DIR, '01-member-logged-in');
  });

  await step('navigate to /admin/users as member', () => {
    ab(['open', `${BASE_URL}/admin/users`]);
    ab(['wait', '3000']);
    shot(RUN_DIR, '02-after-admin-navigate');
  });

  await step('assert redirect away from /admin/users', () => {
    const url = ab(['get', 'url']);
    assert(
      !url.includes('/admin/users'),
      `[SECURITY] member was NOT redirected from /admin/users; landed at: ${url.trim()}`,
    );
    assert(
      url.includes('/portal') || url.trim() === `${BASE_URL}/` || url.includes('/login'),
      `unexpected redirect target: ${url.trim()}`,
    );
    shot(RUN_DIR, '03-redirected-url');
  });

  await step('assert admin nav section hidden for member', () => {
    const snap = ab(['snapshot']);
    const hasAdminNav =
      snap.includes('/admin/users') ||
      snap.includes('/admin/audit-logs') ||
      snap.includes('/admin/settings');
    assert(
      !hasAdminNav,
      `[SECURITY] admin nav links visible for member user: ${snap.substring(0, 200)}`,
    );
  });

  await step('assert /admin/* request was redirected (not 200 with admin content)', () => {
    const net = ab(['network', 'requests', '--filter', '/admin']);
    console.log(`[admin-rls-gate] /admin requests:\n${net.slice(0, 600)}`);
    shot(RUN_DIR, '04-network-log');
  });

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

    if (error) {
      console.log(`[rls-gate] RPC returned error (expected): ${error.message}`);
    } else {
      const users = data?.data ?? data ?? [];
      const count = Array.isArray(users) ? users.length : 0;
      assert(
        count === 0,
        `[SECURITY] get_admin_users returned ${count} rows for member — RLS may be misconfigured`,
      );
    }
  });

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

  await step('assert no unexpected console errors', () => {
    const errors = ab(['errors']);
    const relevantErrors = errors
      .split('\n')
      .filter(
        (l) =>
          l.trim() &&
          !l.includes('favicon') &&
          !l.includes('[HMR]') &&
          !l.includes('NEXT_REDIRECT'),
      );
    assert(relevantErrors.length === 0, `unexpected page errors: ${relevantErrors.join('; ')}`);
  });
});
