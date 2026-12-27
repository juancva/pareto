// @vitest-environment node

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";

import { NOTIFICATION_FLAG_KEYS } from "@repo/types";

const REPO_ROOT = join(__dirname, "..", "..", "..", "..", "..");
const MIGRATIONS_DIR = join(REPO_ROOT, "supabase/migrations");
const WELCOME_FUNCTION_PATH = join(REPO_ROOT, "supabase/functions/send-welcome-email/index.ts");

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
    const allowed = sql.match(/v_allowed_keys text\[\] := ARRAY\[([^\]]+)\]/)?.[1];
    if (!allowed) throw new Error("v_allowed_keys ARRAY not found in migration");
    const sqlKeys = (allowed.match(/'([^']+)'/g) ?? []).map((s) => s.replace(/'/g, "")).sort();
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

  it("welcome flag is enforced in the welcome Edge Function (not orphaned)", () => {
    const functionSrc = readFileSync(WELCOME_FUNCTION_PATH, "utf8");
    expect(
      functionSrc,
      "send-welcome-email must gate on email_welcome_enabled, or the admin Settings toggle is a no-op.",
    ).toContain("email_welcome_enabled");
    expect(
      functionSrc,
      "send-welcome-email must call get_notification_flag to read the welcome toggle.",
    ).toContain("get_notification_flag");
  });
});
