#!/usr/bin/env node
/**
 * Admin Users QA — admin-users.mjs
 *
 * Flow:
 *  1. Login as admin@test.com
 *  2. Navigate to /admin/users — assert table renders
 *  3. Search by target email — assert result row visible
 *  4. Clear search — assert pagination metadata (total > 0)
 *  5. Open row actions for target — change role to admin
 *  6. Confirm dialog — assert toast + DB profile row role
 *  7. Revert role back to standard (cleanup mutation)
 *  8. Deactivate target user — assert badge + DB is_active = false + audit_log row
 *  9. Reactivate target user
 * 10. Cleanup
 */

import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { runFlow, ab, shot } from './_lib/runner.mjs';
import {
  cleanupNamespace,
  findProfileByEmail,
  admin as dbAdmin,
  assert,
  loginAsUser,
} from './_lib/db-assert.mjs';

const FLOW = 'admin-users';
const TS = Date.now();
const TARGET_EMAIL = `qa-admin-target-${TS}@example.com`;
const ADMIN_EMAIL = 'admin@test.com';
const PASSWORD = 'Password123!';
const BASE_URL = 'http://localhost:3000';
const RUN_DIR = resolve(`docs/qa/2026-05-09-overnight-autonomous-qa/runs/${FLOW}-iter1`);

mkdirSync(RUN_DIR, { recursive: true });

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

async function createTargetUser() {
  // Sign up the target user so they appear in the users table
  const { data, error } = await dbAdmin.auth.admin.createUser({
    email: TARGET_EMAIL,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { first_name: 'QA', last_name: 'Target' },
  });
  if (error) throw new Error(`Failed to create target user: ${error.message}`);
  return data.user;
}

async function findAuditLogForTarget(userId, action) {
  const { data, error } = await dbAdmin
    .from('audit_logs')
    .select('*')
    .eq('entity_id', userId)
    .eq('action', action)
    .order('created_at', { ascending: false })
    .limit(1);
  if (error) throw error;
  return data?.[0] ?? null;
}

/* ------------------------------------------------------------------ */
/*  Main flow                                                           */
/* ------------------------------------------------------------------ */

await runFlow({ flow: FLOW, runDir: RUN_DIR }, async ({ step }) => {
  // --- Cleanup from any prior run ---
  await cleanupNamespace('qa-admin-target-');

  // --- Create ephemeral target ---
  let targetUser;
  await step('db: create target user', async () => {
    targetUser = await createTargetUser();
    assert(targetUser?.id, 'target user id missing after creation');
  });

  // --- Login via cookie injection (admin pages use useSearchParams + Suspense; networkidle never fires) ---
  await step('login as admin', async () => {
    await loginAsUser(ADMIN_EMAIL, PASSWORD, { ab, baseUrl: BASE_URL });
    shot(RUN_DIR, '01-logged-in');
  });

  // --- Navigate to /admin/users (bounded wait, no networkidle) ---
  await step('navigate to /admin/users', () => {
    ab(['open', `${BASE_URL}/admin/users`]);
    ab(['wait', '3500']);
    shot(RUN_DIR, '02-admin-users');
  });

  // --- Assert table renders ---
  await step('assert users table visible', () => {
    const snap = ab(['snapshot']);
    assert(snap.includes('Users') || snap.includes('user'), 'users heading not found');
  });

  // --- Search by target email ---
  await step('search by target email', () => {
    ab(['fill', 'input[aria-label="Search users"]', TARGET_EMAIL]);
    ab(['wait', '1500']);
    shot(RUN_DIR, '03-search-result');
    const snap = ab(['snapshot']);
    assert(
      snap.toLowerCase().includes('qa') || snap.includes(TARGET_EMAIL),
      'target user not found in search results',
    );
  });

  // --- Clear search, assert pagination metadata ---
  await step('clear search and assert pagination', () => {
    ab(['fill', 'input[aria-label="Search users"]', '']);
    ab(['wait', '1500']);
    shot(RUN_DIR, '04-all-users');
    // Pagination total should be visible (e.g. "1–10 of N")
    const snap = ab(['snapshot']);
    assert(snap.match(/of\s+\d+/i) || snap.match(/\d+\s+user/i), 'pagination total not found');
  });

  // --- Search target again for action ---
  await step('search target for action', () => {
    ab(['fill', 'input[aria-label="Search users"]', TARGET_EMAIL]);
    ab(['wait', '1500']);
  });

  // --- Open row actions dropdown ---
  await step('open row actions for target', () => {
    // The actions column renders a MoreHorizontal button with aria-label="Row actions"
    ab(['click', 'button[aria-label="Row actions"]']);
    ab(['wait', '500']);
    shot(RUN_DIR, '05-dropdown-open');
  });

  // --- Change role to admin ---
  await step('click change role to admin', () => {
    ab(['click', ':text("Change role to admin")']);
    ab(['wait', '500']);
    shot(RUN_DIR, '06-confirm-dialog');
  });

  await step('confirm role change dialog', () => {
    ab(['click', ':text("Confirm")']);
    ab(['wait', '2000']);
    shot(RUN_DIR, '07-after-role-change');
  });

  // --- DB assert: role changed ---
  await step('db: assert role = admin', async () => {
    const profile = await findProfileByEmail(TARGET_EMAIL);
    assert(profile, 'profile not found after role change');
    assert(profile.app_role === 'admin', `expected app_role=admin, got ${profile.app_role}`);
  });

  // --- Audit log assert for role change ---
  await step('db: assert audit_log ROLE_CHANGED', async () => {
    await new Promise((r) => setTimeout(r, 1000)); // brief wait for async audit write
    const log = await findAuditLogForTarget(targetUser.id, 'role.changed');
    assert(log, 'audit_log row for role.changed not found');
  });

  // --- Revert role back to standard ---
  await step('open row actions again to revert role', () => {
    ab(['click', 'button[aria-label="Row actions"]']);
    ab(['wait', '500']);
  });

  await step('revert role to standard', () => {
    ab(['click', ':text("Change role to standard")']);
    ab(['wait', '500']);
    ab(['click', ':text("Confirm")']);
    ab(['wait', '2000']);
  });

  // --- Deactivate target ---
  await step('open row actions to deactivate', () => {
    ab(['click', 'button[aria-label="Row actions"]']);
    ab(['wait', '500']);
    shot(RUN_DIR, '08-dropdown-deactivate');
  });

  await step('click deactivate', () => {
    ab(['click', ':text("Deactivate")']);
    ab(['wait', '500']);
    shot(RUN_DIR, '09-deactivate-dialog');
  });

  await step('confirm deactivation', () => {
    ab(['click', ':text("Confirm")']);
    ab(['wait', '2000']);
    shot(RUN_DIR, '10-after-deactivate');
  });

  // --- Assert badge shows Deactivated ---
  await step('assert Deactivated badge visible', () => {
    const snap = ab(['snapshot']);
    assert(snap.includes('Deactivated'), 'Deactivated badge not visible after deactivation');
  });

  // --- DB assert: is_active = false ---
  await step('db: assert is_active = false', async () => {
    const profile = await findProfileByEmail(TARGET_EMAIL);
    assert(profile, 'profile not found after deactivation');
    assert(profile.is_active === false, `expected is_active=false, got ${profile.is_active}`);
  });

  // --- Audit log for deactivation ---
  await step('db: assert audit_log USER_DEACTIVATED', async () => {
    await new Promise((r) => setTimeout(r, 1000));
    const log = await findAuditLogForTarget(targetUser.id, 'user.deactivated');
    assert(log, 'audit_log row for user.deactivated not found');
  });

  // --- Reactivate ---
  await step('reactivate target user', () => {
    ab(['click', 'button[aria-label="Row actions"]']);
    ab(['wait', '500']);
    ab(['click', ':text("Reactivate")']);
    ab(['wait', '500']);
    ab(['click', ':text("Confirm")']);
    ab(['wait', '2000']);
    shot(RUN_DIR, '11-reactivated');
  });

  // --- Console + network errors ---
  await step('assert no console errors', () => {
    const errors = ab(['errors']);
    const relevantErrors = errors
      .split('\n')
      .filter((l) => l.trim() && !l.includes('favicon') && !l.includes('[HMR]'));
    assert(relevantErrors.length === 0, `unexpected page errors: ${relevantErrors.join('; ')}`);
  });

  await step('assert no 5xx network errors', () => {
    const net = ab(['network', 'requests', '--filter', '5..']);
    const lines = net.split('\n').filter((l) => l.trim());
    assert(lines.length === 0, `unexpected 5xx requests: ${lines.join('; ')}`);
  });

  // --- Teardown ---
  await cleanupNamespace('qa-admin-target-');
});
