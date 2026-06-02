/**
 * Welcome-email idempotency (integration).
 *
 * @priority P1 - prevents duplicate welcome emails (a user-visible defect)
 * @type Integration (real local Supabase)
 * @gate process.env.SUPABASE_INTEGRATION === "1"
 * @dependencies running local Supabase (pnpm dev:start)
 *
 * Validates the REAL idempotency mechanism (the plan's "claim RPC" was never
 * built; the shipped design is a pre-check + a partial unique index):
 *   1. has_welcome_email(user)  -> false before any welcome log
 *   2. log_email(welcome, user) -> first insert succeeds, pre-check flips true
 *   3. log_email(welcome, user) -> duplicate raises 23505 (the index guard the
 *      Route Handler catches as "already sent")
 *   4. exactly one welcome row remains for the user
 *
 * Why integration, not unit: the guard is the partial unique index
 * `email_logs_welcome_per_user` enforced by Postgres, not application code.
 * A mock cannot prove the index fires.
 *
 * Gate via env so default `pnpm test` stays clean:
 *   SUPABASE_INTEGRATION=1 pnpm --filter @pareto/web test -- tests/integration/auth
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const SUPABASE_URL = process.env.SUPABASE_URL ?? "http://127.0.0.1:54321";
// Well-known local service-role key emitted by `supabase start`. Override via env
// for any non-local target. Service role is the only grantee of these RPCs.
const SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ??
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

const RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

describe.skipIf(!RUN)("welcome email idempotency (integration)", () => {
  let admin: SupabaseClient;
  let userId: string;
  const email = `welcome-${RUN_ID}@example.com`;

  beforeAll(async () => {
    admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    // admin.createUser auto-confirms, so we get a real auth.users row that the
    // email_logs.user_id FK can reference (regardless of enable_confirmations).
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password: "Password123!",
      email_confirm: true,
    });
    if (error || !data.user) {
      throw new Error(`createUser failed: ${error?.message ?? "no user returned"}`);
    }
    userId = data.user.id;
  });

  afterAll(async () => {
    // email_logs is append-only (no delete). Removing the user sets its welcome
    // row's user_id to NULL via FK ON DELETE SET NULL, so the next run's user
    // never collides on the (user_id, template) partial unique index.
    if (userId) await admin.auth.admin.deleteUser(userId);
  });

  it("has_welcome_email is false before any welcome log", async () => {
    const { data, error } = await admin.rpc("has_welcome_email", { p_user_id: userId });
    expect(error).toBeNull();
    expect(data).toBe(false);
  });

  it("logs the first welcome email and flips has_welcome_email to true", async () => {
    const { error: logError } = await admin.rpc("log_email", {
      p_to_email: email,
      p_subject: "Welcome",
      p_template: "welcome",
      p_status: "sent",
      p_user_id: userId,
    });
    expect(logError).toBeNull();

    const { data: has, error } = await admin.rpc("has_welcome_email", { p_user_id: userId });
    expect(error).toBeNull();
    expect(has).toBe(true);
  });

  it("rejects a duplicate welcome insert with a 23505 unique violation", async () => {
    const { error } = await admin.rpc("log_email", {
      p_to_email: email,
      p_subject: "Welcome again",
      p_template: "welcome",
      p_status: "sent",
      p_user_id: userId,
    });
    expect(error).not.toBeNull();
    expect(error?.code).toBe("23505");
  });

  it("keeps exactly one welcome row for the user", async () => {
    const { count, error } = await admin
      .from("email_logs")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("template", "welcome");
    expect(error).toBeNull();
    expect(count).toBe(1);
  });
});
