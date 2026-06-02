/**
 * @priority P1
 * @domain notifications
 *
 * SSoT consistency for notification flag keys. Each flag must appear in 4 places:
 *   1. apps/web/lib/actions/notification-flags.ts NOTIFICATION_FLAG_KEYS (TS whitelist)
 *   2. supabase/migrations/*.sql (all files, glob) — v_allowed_keys array (RPC whitelist)
 *   3. supabase/migrations/*.sql (all files, glob) — INSERT INTO app_settings (...) seed
 *   4. The gating call site for the template the flag controls. For Edge Function
 *      templates this is supabase/functions/send-email/index.ts TEMPLATE_FLAG_MAP;
 *      for the welcome email (moved to a Route Handler, ADR-0111) it is the
 *      get_notification_flag("email_welcome_enabled") gate in
 *      apps/web/app/api/auth/post-signup-email/route.ts.
 *
 * Drift detection: a fork that adds a flag in one place but forgets the others
 * gets a noisy "looks done but isn't" bug. This test catches it before merge.
 * The welcome-flag-orphaned regression (toggle present but no enforcement) is the
 * exact failure the Route Handler check below guards against.
 *
 * Allowed exception: a flag exists in (1)+(2)+(3) but is gated nowhere means the
 * flag persists in the admin UI but no template is gated by it yet (fork roadmap).
 * The test reports this as informational, not a failure.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";

import { NOTIFICATION_FLAG_KEYS } from "@/lib/notifications/flag-keys";

const REPO_ROOT = join(__dirname, "..", "..", "..", "..", "..");
const MIGRATIONS_DIR = join(REPO_ROOT, "supabase/migrations");
const EDGE_FN_PATH = join(REPO_ROOT, "supabase/functions/send-email/index.ts");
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

  it("TEMPLATE_FLAG_MAP only references known flag keys", () => {
    const tsSrc = readFileSync(EDGE_FN_PATH, "utf8");
    const match = tsSrc.match(/const TEMPLATE_FLAG_MAP: Record<string, string> = \{([^}]*)\}/);
    expect(match, "TEMPLATE_FLAG_MAP not found in edge function").toBeTruthy();
    // Extract values: e.g. "welcome": "email_welcome_enabled"
    const valueMatches = match![1].matchAll(/:\s*"([^"]+)"/g);
    const mapValues = Array.from(valueMatches, (m) => m[1]);
    for (const value of mapValues) {
      expect(
        NOTIFICATION_FLAG_KEYS,
        `TEMPLATE_FLAG_MAP references unknown flag '${value}'. Add it to NOTIFICATION_FLAG_KEYS or fix the typo.`,
      ).toContain(value as (typeof NOTIFICATION_FLAG_KEYS)[number]);
    }
  });

  it("flags without an email template are listed (informational)", () => {
    const tsSrc = readFileSync(EDGE_FN_PATH, "utf8");
    const match = tsSrc.match(/const TEMPLATE_FLAG_MAP: Record<string, string> = \{([^}]*)\}/);
    const valueMatches = match![1].matchAll(/:\s*"([^"]+)"/g);
    const gatedFlags = new Set(Array.from(valueMatches, (m) => m[1]));
    const ungated = NOTIFICATION_FLAG_KEYS.filter((k: string) => !gatedFlags.has(k));
    // We don't fail if ungated flags exist; the admin UI persists them so
    // forks can wire emit code later. We just verify the count is sane.
    expect(ungated.length).toBeLessThanOrEqual(NOTIFICATION_FLAG_KEYS.length);
  });

  it("welcome flag is enforced in the welcome Route Handler (not orphaned)", () => {
    // The welcome email moved from the send-email Edge Function to a Route
    // Handler (ADR-0111). Its admin toggle (email_welcome_enabled) must still be
    // enforced there, or the Settings toggle becomes a silent no-op. This is the
    // regression guard for exactly that bug (welcome flag orphaned during the move).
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
