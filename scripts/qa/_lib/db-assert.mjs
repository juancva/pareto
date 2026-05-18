// DB asserts via service role client. Local-only helper for QA scripts.
import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));

function loadEnv() {
  const envPath = resolve(__dirname, '../../../apps/web/.env.local');
  try {
    const content = readFileSync(envPath, 'utf8');
    const env = {};
    for (const line of content.split('\n')) {
      const m = line.match(/^([A-Z_]+)=(.*)$/);
      if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
    return env;
  } catch {
    return {};
  }
}

const env = loadEnv();
const URL = env.NEXT_PUBLIC_SUPABASE_URL || 'http://127.0.0.1:54321';
const SERVICE_KEY = env.SUPABASE_SERVICE_ROLE_KEY;

if (!SERVICE_KEY) {
  console.warn('[db-assert] SUPABASE_SERVICE_ROLE_KEY missing in apps/web/.env.local');
}

export const admin = createClient(URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

export async function findUserByEmail(email) {
  const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
  if (error) throw error;
  return data.users.find(u => u.email?.toLowerCase() === email.toLowerCase()) || null;
}

export async function findProfileByEmail(email) {
  const { data, error } = await admin.from('profiles').select('*').eq('email', email).maybeSingle();
  if (error) throw error;
  return data;
}

export async function findAuditLogsForUser(userId, { limit = 10 } = {}) {
  const { data, error } = await admin
    .from('audit_logs')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data;
}

export async function deleteUserByEmail(email) {
  const u = await findUserByEmail(email);
  if (!u) return false;
  const { error } = await admin.auth.admin.deleteUser(u.id);
  if (error) throw error;
  return true;
}

export async function cleanupNamespace(prefix) {
  const { data } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
  const users = (data?.users || []).filter(u => u.email?.startsWith(prefix));
  for (const u of users) {
    await admin.auth.admin.deleteUser(u.id).catch(() => {});
  }
  return users.length;
}

/**
 * trySignIn — attempt signInWithPassword with given credentials.
 * Returns { ok: true, session } or { ok: false, error }.
 * Used in QA scripts to verify login succeeds/fails after auth changes.
 */
export async function trySignIn(email, password) {
  const { createClient } = await import('@supabase/supabase-js');
  const userClient = createClient(URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await userClient.auth.signInWithPassword({ email, password });
  if (error || !data.session) {
    return { ok: false, error: error?.message || 'no session' };
  }
  return { ok: true, session: data.session };
}

export function assert(condition, message) {
  if (!condition) {
    throw new Error(`[db-assert] ${message}`);
  }
}

/**
 * loginAsUser — bypasses the UI login form by injecting a valid Supabase
 * session directly into the browser's cookies. Avoids the LoginToggle
 * useSearchParams() Suspense-forever bug in headless Chrome (Next.js 16.2+).
 *
 * Steps:
 *   1. Sign in via Supabase admin API (service-role, no browser needed)
 *   2. Serialize the session as @supabase/ssr expects (raw JSON, key = supabase.auth.token)
 *   3. Open the base URL so a domain exists to set cookies on
 *   4. Set the cookie via agent-browser
 *   5. Reload a protected route to confirm the session is accepted
 */
export async function loginAsUser(email, password, { ab, baseUrl = 'http://localhost:3000', protectedRoute = '/portal/dashboard' } = {}) {
  // Sign in server-side using a plain @supabase/supabase-js client (NOT the admin client)
  const { createClient } = await import('@supabase/supabase-js');
  const userClient = createClient(URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  const { data, error } = await userClient.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`loginAsUser sign-in failed: ${error.message}`);
  if (!data.session) throw new Error('loginAsUser: no session returned');

  const session = data.session;
  // @supabase/supabase-js derives the storage key as:
  //   `sb-${supabaseUrl.hostname.split('.')[0]}-auth-token`
  // For local dev (http://127.0.0.1:54321) this becomes 'sb-127-auth-token'.
  // @supabase/ssr stores the value as raw JSON (encodeURIComponent-safe if < 3180 bytes).
  const supabaseHostname = new globalThis.URL(URL).hostname;
  const cookieKey = `sb-${supabaseHostname.split('.')[0]}-auth-token`;
  const cookieValue = JSON.stringify(session);

  // Open the landing page so we have a domain context in which to set cookies.
  // Using --url is enough to set the cookie domain, but opening the page first
  // ensures the daemon has an active page context.
  ab(['open', baseUrl]);
  ab(['wait', '1500']);

  // Inject the session cookie. sameSite value must be title-case per agent-browser CLI.
  ab(['cookies', 'set', cookieKey, cookieValue,
    '--url', baseUrl,
    '--path', '/',
    '--sameSite', 'Lax',
  ]);

  // Navigate to the dashboard to confirm the session is accepted.
  // Use /portal/dashboard (no query params) to avoid the useSearchParams() Suspense issue.
  ab(['open', `${baseUrl}/portal/dashboard`]);
  ab(['wait', '3000']);

  const currentUrl = ab(['get', 'url']).trim();
  if (currentUrl.includes('/login')) {
    throw new Error(`loginAsUser: session cookie not accepted — still on login page. URL: ${currentUrl}`);
  }

  // Navigate to the caller's target route if different from the dashboard
  if (protectedRoute && protectedRoute !== '/portal/dashboard') {
    ab(['open', `${baseUrl}${protectedRoute}`]);
    ab(['wait', '2500']);
  }

  return session;
}
