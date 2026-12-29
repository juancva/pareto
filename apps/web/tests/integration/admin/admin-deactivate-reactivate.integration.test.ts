import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { publicIdOf } from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { commitOnceSomeoneWaits, isHoldingItsLocks } from "@/tests/utils/run-sql";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const SUPABASE_URL = suiteAddress("SUPABASE_URL");
const PUBLISHABLE_KEY =
  process.env.SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";
const SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ??
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

const ADMIN_A_EMAIL = "admin@example.test";
const TEST_PASSWORD = "Password123!";

function makeAnonClient(): SupabaseClient {
  return createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

describe.skipIf(!RUN)("deactivate_user / reactivate_user invariants (integration)", () => {
  let service: SupabaseClient;
  let adminA: SupabaseClient;
  let adminAId: string;
  let standardC: SupabaseClient;
  let standardCId: string;
  let adminBId: string;
  const runTag = Date.now();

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

    adminBId = await createUser(`c6-admin-b-${runTag}@example.test`);
    const { error: promoteError } = await service
      .from("profiles")
      .update({ app_role: "admin" })
      .eq("id", adminBId);
    if (promoteError) throw new Error(`admin promotion failed: ${promoteError.message}`);

    standardCId = await createUser(`c6-standard-c-${runTag}@example.test`);
    standardC = makeAnonClient();
    const { error: cSignInError } = await standardC.auth.signInWithPassword({
      email: `c6-standard-c-${runTag}@example.test`,
      password: TEST_PASSWORD,
    });
    if (cSignInError) throw new Error(`standard sign-in failed: ${cSignInError.message}`);
  });

  afterAll(async () => {
    for (const id of [adminBId, standardCId]) {
      await deleteTestUser(service, id);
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

    const { data: persisted } = await service
      .from("profiles")
      .select("is_active, deactivated_at, deactivated_by")
      .eq("id", adminBId)
      .maybeSingle();
    expect(persisted?.is_active).toBe(false);
    expect(persisted?.deactivated_at).not.toBeNull();
    expect(persisted?.deactivated_by).toBe(adminAId);

    const { data: audit } = await service
      .from("audit_logs")
      .select("user_id, action, entity_type, entity_id, before_data, after_data")
      .eq("action", "user.deactivated")
      .eq("entity_id", await publicIdOf(service, "profiles", adminBId))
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
      .eq("entity_id", await publicIdOf(service, "profiles", adminBId))
      .order("created_at", { ascending: false })
      .limit(1);
    expect(audit?.length ?? 0).toBe(1);
    expect(audit?.[0]).toMatchObject({
      user_id: adminAId,
      entity_type: "user",
      after_data: { is_active: true },
    });
  });

  it.each(["deactivate_user", "reactivate_user"])(
    "%s by two admins at once changes the person once and leaves one audit row",
    async (name) => {
      const { data: person, error: created } = await service.auth.admin.createUser({
        email: `c6-raced-${name}-${runTag}@example.test`,
        email_confirm: true,
      });
      if (created) throw created;
      const id = person.user.id;
      try {
        if (name === "reactivate_user") {
          expect((await adminA.rpc("deactivate_user", { p_user_id: id })).error).toBeNull();
        }
        const heldRow = commitOnceSomeoneWaits(
          `select 1 from public.profiles where id = '${id}' for update`,
          "select pg_sleep(0.5)",
        );
        await vi.waitUntil(isHoldingItsLocks, { timeout: 5_000 });
        const results = await Promise.all(
          [adminA, adminA].map((admin) => admin.rpc(name, { p_user_id: id })),
        );
        await heldRow;
        expect(results.map(({ data }) => data?.status).sort()).toEqual(["no_change", "ok"]);

        const { count } = await service
          .from("audit_logs")
          .select("id", { count: "exact", head: true })
          .eq("action", name === "deactivate_user" ? "user.deactivated" : "user.reactivated")
          .eq("entity_id", await publicIdOf(service, "profiles", id));
        expect(count).toBe(1);
      } finally {
        await deleteTestUser(service, id);
      }
    },
  );

  it.each(["deactivate_user", "reactivate_user"])("%s says when nobody matches", async (name) => {
    const { error } = await adminA.rpc(name, { p_user_id: randomUUID() });
    expect(error?.code).toBe("P0002");
  });

  it("ends the sessions, pending links and pending codes for good, even after a reactivation", async () => {
    const email = `c6-standard-c-${runTag}@example.test`;
    const newRecovery = async () => {
      const { data, error } = await service.auth.admin.generateLink({ type: "recovery", email });
      if (error) throw error;
      return data.properties;
    };
    const open = (tokenHash: string) =>
      makeAnonClient().auth.verifyOtp({ type: "recovery", token_hash: tokenHash });

    expect((await standardC.auth.refreshSession()).error).toBeNull();
    expect((await open((await newRecovery()).hashed_token)).error).toBeNull();
    const pending = await newRecovery();

    const deactivated = await adminA.rpc("deactivate_user", { p_user_id: standardCId });
    expect(deactivated.error).toBeNull();
    expect(deactivated.data).toMatchObject({ status: "ok" });
    const suspended = makeAnonClient();
    expect(
      (await suspended.auth.signInWithPassword({ email, password: TEST_PASSWORD })).error,
    ).toBeNull();
    expect((await suspended.rpc("get_my_actor_id")).data).toBeNull();
    const reactivated = await adminA.rpc("reactivate_user", { p_user_id: standardCId });
    expect(reactivated.error).toBeNull();
    expect(reactivated.data).toMatchObject({ status: "ok" });

    expect((await standardC.auth.refreshSession()).error).not.toBeNull();
    expect((await suspended.rpc("get_my_actor_id")).data).toBeNull();
    const opened = await open(pending.hashed_token);
    expect(opened.error?.code).toBe("otp_expired");
    const typed = await makeAnonClient().auth.verifyOtp({
      type: "recovery",
      email,
      token: pending.email_otp,
    });
    expect(typed.error?.code).toBe("otp_expired");

    const signedInAgain = await makeAnonClient().auth.signInWithPassword({
      email,
      password: TEST_PASSWORD,
    });
    expect(signedInAgain.error).toBeNull();
  });

  it("lets a deactivated person sign in only to learn that the account is deactivated", async () => {
    const { error } = await adminA.rpc("deactivate_user", { p_user_id: standardCId });
    expect(error).toBeNull();

    const client = makeAnonClient();
    const signIn = await client.auth.signInWithPassword({
      email: `c6-standard-c-${runTag}@example.test`,
      password: TEST_PASSWORD,
    });
    expect(signIn.error).toBeNull();

    const profile = await client.rpc("get_my_profile");
    expect(profile.error).toBeNull();
    expect(profile.data).toMatchObject({ is_active: false });
  });

  async function whileAdminAIsTheOnlyActiveOne(check: () => Promise<void>) {
    const { data: others } = await service
      .from("profiles")
      .select("id")
      .eq("app_role", "admin")
      .eq("is_active", true)
      .is("deleted_at", null)
      .neq("id", adminAId)
      .throwOnError();
    const otherIds = others.map(({ id }) => id);
    expect(otherIds).toContain(adminBId);

    await service
      .from("profiles")
      .update({ is_active: false, deactivated_at: new Date().toISOString() })
      .in("id", otherIds)
      .throwOnError();
    try {
      await check();
    } finally {
      await service
        .from("profiles")
        .update({ app_role: "admin", is_active: true, deactivated_at: null })
        .in("id", otherIds)
        .throwOnError();
    }
  }

  async function profileOf(id: string) {
    const { data } = await service
      .from("profiles")
      .select("app_role, is_active, updated_at")
      .eq("id", id)
      .single()
      .throwOnError();
    return data;
  }

  it("refuses to deactivate the last active admin", async () => {
    await whileAdminAIsTheOnlyActiveOne(async () => {
      const { error } = await adminA.rpc("deactivate_user", { p_user_id: adminAId });
      expect(error?.message).toMatch(/last active admin/i);
      expect(await profileOf(adminAId)).toMatchObject({ is_active: true });
    });
  });

  it("lets the only active admin take the role from a deactivated one", async () => {
    await whileAdminAIsTheOnlyActiveOne(async () => {
      const { error } = await adminA.rpc("update_user_app_role", {
        p_user_id: adminBId,
        p_new_role: "standard",
        p_expected_updated_at: (await profileOf(adminBId)).updated_at,
      });
      expect(error).toBeNull();
      expect(await profileOf(adminBId)).toMatchObject({ app_role: "standard" });
    });
  });
});
