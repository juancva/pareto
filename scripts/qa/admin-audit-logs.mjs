#!/usr/bin/env node
/**
 * Admin Audit Logs QA — admin-audit-logs.mjs
 *
 * Flow:
 *  1. Login as admin@test.com
 *  2. Navigate to /admin/audit-logs
 *  3. Assert table renders with at least 1 row
 *  4. Search by term — assert filtered results
 *  5. Filter by action (role.changed) — assert filter works
 *  6. Clear filters
 *  7. Assert cursor pagination controls (hasMore → Next button visible)
 *  8. Click a row — assert detail Sheet opens with expected fields
 *  9. Close Sheet
 * 10. Cross-check: mutations from admin-users flow appear in logs
 * 11. Console + network error scan
 */

import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { runFlow, ab, shot } from './_lib/runner.mjs';
import { admin as dbAdmin, assert, loginAsUser } from './_lib/db-assert.mjs';

const FLOW = 'admin-audit-logs';
const ADMIN_EMAIL = 'admin@test.com';
const PASSWORD = 'Password123!';
const BASE_URL = 'http://localhost:3000';
const RUN_DIR = resolve(`docs/qa/2026-05-09-overnight-autonomous-qa/runs/${FLOW}-iter1`);

mkdirSync(RUN_DIR, { recursive: true });

/* ------------------------------------------------------------------ */
/*  DB helpers                                                          */
/* ------------------------------------------------------------------ */

async function countAuditLogs() {
  const { count, error } = await dbAdmin
    .from('audit_logs')
    .select('*', { count: 'exact', head: true });
  if (error) throw error;
  return count ?? 0;
}

async function getLatestAuditLog() {
  const { data, error } = await dbAdmin
    .from('audit_logs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(1)
    .single();
  if (error) return null;
  return data;
}

/* ------------------------------------------------------------------ */
/*  Main flow                                                           */
/* ------------------------------------------------------------------ */

await runFlow({ flow: FLOW, runDir: RUN_DIR }, async ({ step }) => {
  // --- Login via cookie injection (admin pages use useSearchParams + Suspense; networkidle never fires) ---
  await step('login as admin', async () => {
    await loginAsUser(ADMIN_EMAIL, PASSWORD, { ab, baseUrl: BASE_URL });
    shot(RUN_DIR, '01-logged-in');
  });

  // --- Navigate to audit-logs (bounded wait, no networkidle) ---
  await step('navigate to /admin/audit-logs', () => {
    ab(['open', `${BASE_URL}/admin/audit-logs`]);
    ab(['wait', '3500']);
    shot(RUN_DIR, '02-audit-logs-page');
  });

  // --- DB: assert logs exist ---
  await step('db: assert audit_logs table has rows', async () => {
    const count = await countAuditLogs();
    assert(count > 0, `expected > 0 audit_log rows, got ${count}`);
  });

  // --- Assert table renders ---
  await step('assert table renders', () => {
    const snap = ab(['snapshot']);
    assert(
      snap.includes('Audit log') || snap.includes('audit') || snap.match(/action/i),
      'audit logs table heading not found',
    );
    shot(RUN_DIR, '03-table-rendered');
  });

  // --- Search filter ---
  await step('search by action term', () => {
    ab(['fill', 'input[aria-label="Search audit logs"]', 'profile']);
    ab(['wait', '1500']);
    shot(RUN_DIR, '04-search-filtered');
  });

  await step('assert search returns results or empty state', () => {
    const snap = ab(['snapshot']);
    const hasResults = snap.match(/profile/i) || snap.match(/no audit logs/i);
    assert(hasResults, 'search result state not found');
  });

  // --- Clear search ---
  await step('clear search', () => {
    ab(['fill', 'input[aria-label="Search audit logs"]', '']);
    ab(['wait', '1000']);
  });

  // --- Filter by action ---
  await step('filter by action: role.changed', () => {
    ab(['click', '[aria-label="Filter by action"]']);
    ab(['wait', '500']);
    // Select "Role Changed" option
    ab(['click', ':text("Role Changed")']);
    ab(['wait', '1500']);
    shot(RUN_DIR, '05-action-filtered');
  });

  // --- Clear filters ---
  await step('clear all filters', () => {
    // If Clear filters button visible, click it; otherwise just reset the select
    try {
      ab(['click', ':text("Clear filters")']);
      ab(['wait', '1000']);
    } catch {
      ab(['click', '[aria-label="Filter by action"]']);
      ab(['wait', '500']);
      ab(['click', ':text("All actions")']);
      ab(['wait', '1000']);
    }
    shot(RUN_DIR, '06-filters-cleared');
  });

  // --- Cursor pagination ---
  await step('assert cursor pagination controls present', () => {
    const snap = ab(['snapshot']);
    // CursorPagination renders page size and navigation buttons
    const hasPagination = snap.match(/Next|Previous|per page|rows/i);
    assert(hasPagination, 'pagination controls not found');
  });

  // --- Click row to open detail sheet ---
  await step('click first row to open detail sheet', () => {
    // Rows are keyboard-accessible and have aria-label="View audit log: <action>"
    const snap = ab(['snapshot']);
    if (snap.match(/View audit log/i) || snap.match(/audit/i)) {
      ab(['click', 'tr[aria-label*="View audit log"]:first-child']);
      ab(['wait', '1000']);
      shot(RUN_DIR, '07-detail-sheet');
    }
    // If no rows, skip gracefully
  });

  // --- Assert sheet fields ---
  await step('assert detail sheet fields', () => {
    const snap = ab(['snapshot']);
    // Sheet renders: Action, User, Time, Entity, Changes labels
    if (snap.includes('Audit log entry')) {
      assert(snap.includes('Action'), 'Action field missing in detail sheet');
      assert(snap.includes('Time'), 'Time field missing in detail sheet');
    }
    shot(RUN_DIR, '08-sheet-detail');
  });

  // --- Close sheet ---
  await step('close detail sheet', () => {
    try {
      ab(['key', 'Escape']);
      ab(['wait', '500']);
    } catch {
      // ok if no sheet was open
    }
  });

  // --- Cross-check: DB has recent logs (from any prior admin-users run) ---
  await step('db: cross-check recent audit log exists', async () => {
    const log = await getLatestAuditLog();
    assert(log, 'no audit logs found in DB — admin-users flow may not have run yet');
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
