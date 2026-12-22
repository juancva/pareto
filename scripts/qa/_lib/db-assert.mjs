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
  const { data, error: listError } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
  if (listError) throw listError;
  const users = (data?.users || []).filter(u => u.email?.startsWith(prefix));
  for (const u of users) {
    const { error } = await admin.auth.admin.deleteUser(u.id);
    if (error) throw error;
  }
  return users.length;
}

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

export async function loginAsUser(email, password, { ab, baseUrl = 'http://localhost:3000', protectedRoute = '/portal/dashboard' } = {}) {
  const { createClient } = await import('@supabase/supabase-js');
  const userClient = createClient(URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  const { data, error } = await userClient.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`loginAsUser sign-in failed: ${error.message}`);
  if (!data.session) throw new Error('loginAsUser: no session returned');

  const session = data.session;
  const supabaseHostname = new globalThis.URL(URL).hostname;
  const cookieKey = `sb-${supabaseHostname.split('.')[0]}-auth-token`;
  const cookieValue = JSON.stringify(session);

  ab(['open', baseUrl]);
  ab(['wait', '1500']);

  ab(['cookies', 'set', cookieKey, cookieValue,
    '--url', baseUrl,
    '--path', '/',
    '--sameSite', 'Lax',
  ]);

  ab(['open', `${baseUrl}/portal/dashboard`]);
  ab(['wait', '3000']);

  const currentUrl = ab(['get', 'url']).trim();
  if (currentUrl.includes('/login')) {
    throw new Error(`loginAsUser: session cookie not accepted — still on login page. URL: ${currentUrl}`);
  }

  if (protectedRoute && protectedRoute !== '/portal/dashboard') {
    ab(['open', `${baseUrl}${protectedRoute}`]);
    ab(['wait', '2500']);
  }

  return session;
}
