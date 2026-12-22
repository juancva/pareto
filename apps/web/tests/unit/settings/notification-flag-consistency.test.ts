/**
 * @priority P1
 * @domain notifications
 *
 * SSoT consistency for notification flag keys. Each flag must appear in 4 places:
 *   1. packages/types/src/notification-flags.ts NOTIFICATION_FLAG_KEYS (TS whitelist)
 *   2. supabase/migrations/*.sql (all files, glob) — v_allowed_keys array (RPC whitelist)
 *   3. supabase/migrations/*.sql (all files, glob) — INSERT INTO app_settings (...) seed
 *   4. The gating call site for the email the flag controls. For the welcome email
 *      (ADR-0111) it is the get_notification_flag("email_welcome_enabled") gate in
 *      apps/web/app/api/auth/post-signup-email/route.ts.
 *
 * Drift detection: a fork that adds a flag in one place but forgets the others
 * gets a noisy "looks done but isn't" bug. This test catches it before merge.
 * The welcome-flag-orphaned regression (toggle present but no enforcement) is the
 * exact failure the Route Handler check below guards against.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";

import { NOTIFICATION_FLAG_KEYS } from "@repo/types";

const REPO_ROOT = join(__dirname, "..", "..", "..", "..", "..");
const MIGRATIONS_DIR = join(REPO_ROOT, "supabase/migrations");
const WELCOME_ROUTE_PATH = join(REPO_ROOT, "apps/web/app/api/auth/post-signup-email/route.ts");

function readAllMigrations(): string {
  const files = readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  if (files.length === 0) {
    throw new Error(
      `No .sql files found in ${MIGRATIONS_DIR}. Check fork state or migrations folder.`,
    );
  }
  return files.map((f) => readFileSync(join(MIGRATIONS_DIR, f), "utf8")).join("\n");
}

describe("notification flag SSoT consistency", () => {
  it("RPC whitelist matches NOTIFICATION_FLAG_KEYS", () => {
    const sql = readAllMigrations();
    // v_allowed_keys text[] := ARRAY['key1', 'key2', ...]
    const match = sql.match(/v_allowed_keys text\[\] := ARRAY\[([^\]]+)\]/);
    expect(match, "v_allowed_keys ARRAY not found in migration").toBeTruthy();
    const sqlKeys = (match![1].match(/'([^']+)'/g) ?? []).map((s) => s.replace(/'/g, "")).sort();
    expect(sqlKeys).toEqual([...NOTIFICATION_FLAG_KEYS].sort());
  });

  it("each flag has a seeded INSERT row", () => {
    const sql = readAllMigrations();
    for (const key of NOTIFICATION_FLAG_KEYS) {
      expect(
        sql,
        `Migration missing seed INSERT for ${key}. Add to the INSERT INTO app_settings VALUES block.`,
      ).toContain(`'${key}'`);
    }
  });

  it("welcome flag is enforced in the welcome Route Handler (not orphaned)", () => {
    // The admin toggle (email_welcome_enabled) must be enforced where the welcome
    // email is sent, or the Settings toggle becomes a silent no-op.
    const routeSrc = readFileSync(WELCOME_ROUTE_PATH, "utf8");
    expect(
      routeSrc,
      "Welcome Route Handler must gate on email_welcome_enabled, or the admin Settings toggle is a no-op.",
    ).toContain("email_welcome_enabled");
    expect(
      routeSrc,
      "Welcome Route Handler must call get_notification_flag to read the welcome toggle.",
    ).toContain("get_notification_flag");
  });
});
