/**
 * deactivate_user / reactivate_user invariant suite (integration).
 *
 * @priority P1 - admin user-management RPCs; security-critical (authz + last-admin lockout guard).
 * @type Integration (real local Supabase)
 * @gate process.env.SUPABASE_INTEGRATION === "1"
 * @dependencies running local Supabase (pnpm supabase:start) with the seeded admin.
 *
 * Why this exists (C6, architecture grilling 2026-06-11):
 *   The unit "contract" tests for these RPCs mocked supabase.rpc and asserted the mock
 *   received what the test passed in — zero production code involved, illusory coverage.
 *   The real invariants live in plpgsql (SECURITY DEFINER, authz inside the function,
 *   last-admin guard with FOR UPDATE) and are only observable through real PostgREST
 *   round-trips. Kill criterion: deleting the last-admin guard from the SQL MUST fail
 *   this suite — assertions match the SPECIFIC error message, because without the guard
 *   the self-deactivate check would still raise (a different error).
 *
 * Invariants covered:
 *   - deactivate_user: standard (non-admin) caller rejected (authz inside the RPC).
 *   - deactivate_user: self-deactivation rejected.
 *   - deactivate_user: with 2+ active admins, deactivating one succeeds + audit row.
 *   - deactivate_user: deactivating the LAST active admin fails (lockout guard).
 *   - reactivate_user: standard caller rejected; happy path reactivates + audit row.
 *
 * Run: SUPABASE_INTEGRATION=1 pnpm --filter @repo/web test -- tests/integration/admin
 * NOTE: shares the slot-0 local stack; do not run concurrently with other integration suites.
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
// Local service-role key; bypasses RLS (and protect_profile_fields, which exempts
// service_role) to build fixtures, read audit rows, and clean up.
const SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ??
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

// Seeded fixtures from supabase/seed.sql.
const ADMIN_A_EMAIL = "admin@example.com";
const TEST_PASSWORD = "Ab12345678.";

function makeAnonClient(): SupabaseClient {
  return createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

describe.skipIf(!RUN)("deactivate_user / reactivate_user invariants (integration)", () => {
  let service: SupabaseClient; // service-role: fixtures + assertions + cleanup
  let adminA: SupabaseClient; // seeded admin (caller for admin-side invariants)
  let adminAId: string;
  let standardC: SupabaseClient; // created standard user (caller for authz invariants)
  let standardCId: string;
  let adminBId: string; // created admin (deactivation target)
  const runTag = Date.now();

  /** Creates a confirmed user and returns its id. Profile row comes from the auto_create_profile trigger. */
  async function createUser(email: string): Promise<string> {
    const { data, error } = await service.auth.admin.createUser({
      email,
      password: TEST_PASSWORD,
      email_confirm: true,
    });
    if (error || !data.user) throw new Error(`createUser(${email}) failed: ${error?.message}`);
    return data.user.id;
  }

  beforeAll(async () => {
    service = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    adminA = makeAnonClient();
    const { data: signIn, error: signInError } = await adminA.auth.signInWithPassword({
      email: ADMIN_A_EMAIL,
      password: TEST_PASSWORD,
    });
    if (signInError || !signIn.user) {
      throw new Error(
        `admin sign-in failed: ${signInError?.message}. ` +
          "Ensure local Supabase is running with the seeded admin (pnpm supabase:reset).",
      );
    }
    adminAId = signIn.user.id;

    // Fixture: a second admin (deactivation target) + a standard caller.
    adminBId = await createUser(`c6-admin-b-${runTag}@example.com`);
    // Promotion via direct update: protect_profile_fields exempts service_role.
    const { error: promoteError } = await service
      .from("profiles")
      .update({ app_role: "admin" })
      .eq("id", adminBId);
    if (promoteError) throw new Error(`admin promotion failed: ${promoteError.message}`);

    standardCId = await createUser(`c6-standard-c-${runTag}@example.com`);
    standardC = makeAnonClient();
    const { error: cSignInError } = await standardC.auth.signInWithPassword({
      email: `c6-standard-c-${runTag}@example.com`,
      password: TEST_PASSWORD,
    });
    if (cSignInError) throw new Error(`standard sign-in failed: ${cSignInError.message}`);
  });

  afterAll(async () => {
    // Best-effort: remove the audit rows this suite created, then the users
    // (profiles cascade via profiles_new_id_fkey ON DELETE CASCADE).
    await service
      .from("audit_logs")
      .delete()
      .in("action", ["user.deactivated", "user.reactivated"])
      .eq("entity_id", adminBId)
      .then(
        () => undefined,
        () => undefined,
      );
    for (const id of [adminBId, standardCId]) {
      if (!id) continue;
      await service.auth.admin.deleteUser(id).then(
        () => undefined,
        () => undefined,
      );
    }
  });

  it("rejects deactivate_user from a standard (non-admin) caller", async () => {
    const { data, error } = await standardC.rpc("deactivate_user", { p_user_id: adminBId });

    expect(data).toBeNull();
    expect(error).not.toBeNull();
    expect(error?.message).toMatch(/access denied/i);
  });

  it("rejects reactivate_user from a standard (non-admin) caller", async () => {
    const { data, error } = await standardC.rpc("reactivate_user", { p_user_id: adminBId });

    expect(data).toBeNull();
    expect(error).not.toBeNull();
    expect(error?.message).toMatch(/access denied/i);
  });

  it("rejects self-deactivation even for an admin", async () => {
    // Pre-condition: 2+ active admins (seed guarantees this), so the last-admin
    // guard does not mask the self-deactivation check.
    const { count } = await service
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("app_role", "admin")
      .eq("is_active", true)
      .is("deleted_at", null);
    expect(count ?? 0).toBeGreaterThanOrEqual(2);

    const { error } = await adminA.rpc("deactivate_user", { p_user_id: adminAId });

    expect(error).not.toBeNull();
    expect(error?.message).toMatch(/cannot deactivate yourself/i);
  });

  it("deactivates another admin (2+ admins active) and writes the audit row atomically", async () => {
    const { data, error } = await adminA.rpc("deactivate_user", { p_user_id: adminBId });

    expect(error).toBeNull();
    expect(data).toMatchObject({ status: "ok", user_id: adminBId });

    // State persisted (verified independently via service-role).
    const { data: persisted } = await service
      .from("profiles")
      .select("is_active, deactivated_at, deactivated_by")
      .eq("id", adminBId)
      .maybeSingle();
    expect(persisted?.is_active).toBe(false);
    expect(persisted?.deactivated_at).not.toBeNull();
    expect(persisted?.deactivated_by).toBe(adminAId);

    // Audit row written by the RPC itself (same transaction), not the client.
    const { data: audit } = await service
      .from("audit_logs")
      .select("user_id, action, entity_type, entity_id, before_data, after_data")
      .eq("action", "user.deactivated")
      .eq("entity_id", adminBId)
      .order("created_at", { ascending: false })
      .limit(1);
    expect(audit?.length ?? 0).toBe(1);
    expect(audit?.[0]).toMatchObject({
      user_id: adminAId,
      entity_type: "user",
      after_data: { is_active: false },
    });
  });

  it("reactivates a deactivated user and writes the audit row atomically", async () => {
    const { data, error } = await adminA.rpc("reactivate_user", { p_user_id: adminBId });

    expect(error).toBeNull();
    expect(data).toMatchObject({ status: "ok", user_id: adminBId });

    const { data: persisted } = await service
      .from("profiles")
      .select("is_active, deactivated_at, deactivated_by")
      .eq("id", adminBId)
      .maybeSingle();
    expect(persisted?.is_active).toBe(true);
    expect(persisted?.deactivated_at).toBeNull();
    expect(persisted?.deactivated_by).toBeNull();

    const { data: audit } = await service
      .from("audit_logs")
      .select("user_id, action, entity_type, entity_id, after_data")
      .eq("action", "user.reactivated")
      .eq("entity_id", adminBId)
      .order("created_at", { ascending: false })
      .limit(1);
    expect(audit?.length ?? 0).toBe(1);
    expect(audit?.[0]).toMatchObject({
      user_id: adminAId,
      entity_type: "user",
      after_data: { is_active: true },
    });
  });

  it("refuses to deactivate the LAST active admin (lockout guard)", async () => {
    // Build the last-admin state: flip is_active off for every OTHER active admin
    // (service_role bypasses protect_profile_fields), leaving adminA as the only
    // active admin. Restored in finally even if the assertion throws.
    const { data: others, error: listError } = await service
      .from("profiles")
      .select("id")
      .eq("app_role", "admin")
      .eq("is_active", true)
      .is("deleted_at", null)
      .neq("id", adminAId);
    expect(listError).toBeNull();
    const otherIds = (others ?? []).map((r) => r.id as string);
    expect(otherIds.length).toBeGreaterThan(0);

    const { error: flipError } = await service
      .from("profiles")
      .update({ is_active: false })
      .in("id", otherIds);
    expect(flipError).toBeNull();

    try {
      const { error } = await adminA.rpc("deactivate_user", { p_user_id: adminAId });

      expect(error).not.toBeNull();
      // Message-specific on purpose: without the last-admin guard this call would
      // still fail ("Cannot deactivate yourself"), which must NOT pass this test.
      expect(error?.message).toMatch(/last active admin/i);

      // The guard aborted before any write: adminA remains active.
      const { data: a } = await service
        .from("profiles")
        .select("is_active")
        .eq("id", adminAId)
        .maybeSingle();
      expect(a?.is_active).toBe(true);
    } finally {
      // Restore the flipped admins (is_active was the only column touched).
      await service.from("profiles").update({ is_active: true }).in("id", otherIds);
    }
  });
});
