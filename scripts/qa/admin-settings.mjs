#!/usr/bin/env node
/**
 * Admin Settings QA — admin-settings.mjs
 *
 * Flow:
 *  1. Login as admin@test.com
 *  2. Navigate to /admin/settings
 *  3. Assert General tab renders with Application name input
 *  4. Read current app_name from DB (as baseline)
 *  5. Change app_name to a benign QA value
 *  6. Save and assert toast success
 *  7. Assert persistence: re-open page and verify new value in input
 *  8. Restore original app_name
 *  9. Navigate to Notifications tab — assert notification toggles render
 * 10. Navigate to Legal tab — assert legal page editor renders
 * 11. Console + network error scan
 */

import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { runFlow, ab, shot } from './_lib/runner.mjs';
import { admin as dbAdmin, assert, loginAsUser } from './_lib/db-assert.mjs';

const FLOW = 'admin-settings';
const ADMIN_EMAIL = 'admin@test.com';
const PASSWORD = 'Password123!';
const BASE_URL = 'http://localhost:3000';
const QA_APP_NAME = 'Pareto QA Test';
const RUN_DIR = resolve(`docs/qa/2026-05-09-overnight-autonomous-qa/runs/${FLOW}-iter1`);

mkdirSync(RUN_DIR, { recursive: true });

/* ------------------------------------------------------------------ */
/*  DB helpers                                                          */
/* ------------------------------------------------------------------ */

async function getAppSetting(key) {
  const { data, error } = await dbAdmin
    .from('app_settings')
    .select('value')
    .eq('key', key)
    .maybeSingle();
  if (error) throw error;
  return data?.value ?? null;
}

/* ------------------------------------------------------------------ */
/*  Main flow                                                           */
/* ------------------------------------------------------------------ */

await runFlow({ flow: FLOW, runDir: RUN_DIR }, async ({ step }) => {
  // --- Read baseline ---
  let originalAppName = 'Pareto';
  await step('db: read original app_name', async () => {
    const val = await getAppSetting('app_name');
    if (val) originalAppName = val;
  });

  // --- Login via cookie injection (admin pages use useSearchParams + Suspense) ---
  await step('login as admin', async () => {
    await loginAsUser(ADMIN_EMAIL, PASSWORD, { ab, baseUrl: BASE_URL });
    shot(RUN_DIR, '01-logged-in');
  });

  // --- Navigate to settings (bounded wait, no networkidle) ---
  await step('navigate to /admin/settings', () => {
    ab(['open', `${BASE_URL}/admin/settings`]);
    ab(['wait', '3500']);
    shot(RUN_DIR, '02-settings-page');
  });

  // --- Assert General tab renders ---
  await step('assert general tab: application name input', () => {
    const snap = ab(['snapshot']);
    assert(
      snap.includes('Application name') || snap.includes('app-name'),
      'Application name label not found on settings page',
    );
    shot(RUN_DIR, '03-general-tab');
  });

  // --- Modify app name ---
  await step('change application name', () => {
    ab(['triple-click', 'input#app-name']);
    ab(['wait', '300']);
    ab(['fill', 'input#app-name', QA_APP_NAME]);
    shot(RUN_DIR, '04-name-changed');
  });

  // --- Save ---
  await step('save app name', () => {
    ab(['click', ':text("Save changes")']);
    ab(['wait', '2000']);
    shot(RUN_DIR, '05-after-save');
  });

  // --- Assert toast success ---
  await step('assert success toast or confirmation', () => {
    const snap = ab(['snapshot']);
    const hasFeedback =
      snap.includes('saved') ||
      snap.includes('updated') ||
      snap.includes('success') ||
      snap.includes(QA_APP_NAME);
    assert(hasFeedback, 'no success feedback found after saving app name');
  });

  // --- DB assert: app_name persisted ---
  await step('db: assert app_name = QA value', async () => {
    const val = await getAppSetting('app_name');
    assert(val === QA_APP_NAME, `expected app_name="${QA_APP_NAME}", got "${val}"`);
  });

  // --- Reload page and assert persistence ---
  await step('reload and verify persisted app name', () => {
    ab(['open', `${BASE_URL}/admin/settings`]);
    ab(['wait', '3500']);
    shot(RUN_DIR, '06-reloaded');
    const snap = ab(['snapshot']);
    assert(
      snap.includes(QA_APP_NAME),
      `app name not persisted after reload; expected "${QA_APP_NAME}" in page`,
    );
  });

  // --- Restore original app name ---
  await step('restore original app name', () => {
    ab(['triple-click', 'input#app-name']);
    ab(['wait', '300']);
    ab(['fill', 'input#app-name', originalAppName]);
    ab(['click', ':text("Save changes")']);
    ab(['wait', '2000']);
    shot(RUN_DIR, '07-restored');
  });

  // --- Navigate to Notifications tab ---
  await step('navigate to notifications tab', () => {
    ab(['click', ':text("Notifications")']);
    ab(['wait', '1000']);
    shot(RUN_DIR, '08-notifications-tab');
    const snap = ab(['snapshot']);
    assert(
      snap.match(/notification/i) || snap.match(/toggle/i) || snap.match(/email/i),
      'notifications tab content not found',
    );
  });

  // --- Navigate to Legal tab ---
  await step('navigate to legal tab', () => {
    ab(['click', ':text("Legal")']);
    ab(['wait', '1000']);
    shot(RUN_DIR, '09-legal-tab');
    const snap = ab(['snapshot']);
    assert(
      snap.match(/legal/i) || snap.match(/privacy/i) || snap.match(/terms/i) || snap.match(/editor/i),
      'legal tab content not found',
    );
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
});
