/**
 * admin_update_user_profile end-to-end regression (integration).
 *
 * @priority P1 - admin user-management RPC; security-adjacent (audit trail).
 * @type Integration (real local Supabase)
 * @gate process.env.SUPABASE_INTEGRATION === "1"
 * @dependencies running local Supabase (pnpm supabase:start) with the seeded admin.
 *
 * Why this exists (TC013, 2026-05-25):
 *   admin_update_user_profile wrote its audit row via log_audit_event(), whose role
 *   gate (assert_internal_role) only accepts service_role/supabase_admin/postgres.
 *   A real admin calls the RPC through PostgREST with the session role = 'authenticated';
 *   SECURITY DEFINER changes current_user but NOT the `role` GUC, so the audit write
 *   raised 'service_role required' (42501) and the ENTIRE edit transaction aborted.
 *   Net effect: no admin could edit any user. The unit tests for this domain mock the
 *   Supabase client, so they could NEVER catch this runtime DB behavior. This integration
 *   test round-trips through real PostgREST as an authenticated admin, which is the only
 *   layer that reproduces the bug. Fix: migration 20260525221021 (direct audit INSERT).
 *
 * Gate via env var so default `pnpm test` stays clean (no Supabase prerequisite):
 *   SUPABASE_INTEGRATION=1 pnpm --filter @pareto/web test -- tests/integration/admin
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const SUPABASE_URL = process.env.SUPABASE_URL ?? "http://127.0.0.1:54321";
// Local Supabase publishable (anon) key; stable across `supabase start` unless the
// local project rotates its anon JWT. Override via env var for non-local targets.
const PUBLISHABLE_KEY =
  process.env.SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";
// Local service-role key; bypasses RLS to read audit rows + restore fixtures.
const SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ??
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

// Seeded fixtures from supabase/seed.sql.
const ADMIN_EMAIL = "admin@example.com";
const ADMIN_PASSWORD = "Password123!";
// owner@example.com: a non-admin target the admin is allowed to edit.
const TARGET_ID = "00000000-0000-0000-0000-000000000011";

describe.skipIf(!RUN)("admin_update_user_profile (integration)", () => {
  let adminClient: SupabaseClient; // authenticated as the seeded admin (role=authenticated)
  let service: SupabaseClient; // service-role, for assertions + cleanup
  let originalFirstName: string | null = null;
  const newFirstName = `RegressionEdit-${Date.now()}`;

  beforeAll(async () => {
    service = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // Sign in as the seeded (already-confirmed) admin. signInWithPassword works
    // regardless of enable_confirmations, so this is robust to config drift.
    adminClient = createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error: signInError } = await adminClient.auth.signInWithPassword({
      email: ADMIN_EMAIL,
      password: ADMIN_PASSWORD,
    });
    if (signInError) {
      throw new Error(
        `admin sign-in failed: ${signInError.message}. ` +
          "Ensure local Supabase is running with the seeded admin (pnpm supabase:reset).",
      );
    }

    // Capture the target's current first_name to restore in afterAll.
    const { data } = await service
      .from("profiles")
      .select("first_name")
      .eq("id", TARGET_ID)
      .maybeSingle();
    originalFirstName = data?.first_name ?? null;
  });

  afterAll(async () => {
    // Restore the target's first_name (first_name is not a protected column, so a
    // service-role direct update is fine and bypasses the protect_profile_fields trigger).
    await service
      .from("profiles")
      .update({ first_name: originalFirstName })
      .eq("id", TARGET_ID)
      .then(
        () => undefined,
        () => undefined,
      );
    // Best-effort: remove the audit rows this test created.
    await service
      .from("audit_logs")
      .delete()
      .eq("action", "user.profile_updated")
      .eq("entity_id", TARGET_ID)
      .then(
        () => undefined,
        () => undefined,
      );
  });

  it("lets an authenticated admin edit a user and returns the updated row", async () => {
    // This is the exact call that aborted with 42501 'service_role required' before the
    // fix: the authenticated admin's RPC hit log_audit_event's internal-role gate.
    const { data, error } = await adminClient.rpc("admin_update_user_profile", {
      p_user_id: TARGET_ID,
      p_first_name: newFirstName,
    });

    expect(error).toBeNull();
    expect(data).toMatchObject({ id: TARGET_ID, first_name: newFirstName });

    // The change actually persisted (verified independently via service-role).
    const { data: persisted } = await service
      .from("profiles")
      .select("first_name")
      .eq("id", TARGET_ID)
      .maybeSingle();
    expect(persisted?.first_name).toBe(newFirstName);
  });

  it("writes an audit_logs row for the profile edit", async () => {
    // The fix preserves the audit trail via a direct INSERT (not log_audit_event).
    const { data, error } = await service
      .from("audit_logs")
      .select("action, entity_type, entity_id, after_data")
      .eq("action", "user.profile_updated")
      .eq("entity_id", TARGET_ID)
      .order("created_at", { ascending: false })
      .limit(1);

    expect(error).toBeNull();
    expect(data?.length ?? 0).toBeGreaterThanOrEqual(1);
    expect(data?.[0]).toMatchObject({
      action: "user.profile_updated",
      entity_type: "user",
      entity_id: TARGET_ID,
    });
    expect(data?.[0]?.after_data).toMatchObject({ first_name: newFirstName });
  });
});
