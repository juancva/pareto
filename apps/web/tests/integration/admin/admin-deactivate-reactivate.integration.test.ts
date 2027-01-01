import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { publicIdOf } from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { commitOnceSomeoneWaits, isHoldingItsLocks } from "@/tests/utils/run-sql";
import { serviceClient, visitorClient } from "@/tests/utils/suite-clients";
import { createSignedInPerson, setProfile } from "@/tests/utils/test-person";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const ADMIN_A_EMAIL = "admin@example.test";
const TEST_PASSWORD = "Password123!";

describe.skipIf(!RUN)("deactivate_user / reactivate_user invariants (integration)", () => {
  const service = serviceClient();
  let adminA: SupabaseClient;
  let adminAId: string;
  let standardC: SupabaseClient;
  let standardCId: string;
  let standardCEmail: string;
  let adminBId: string;

  beforeAll(async () => {
    adminA = visitorClient();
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

    ({ id: adminBId } = await createSignedInPerson(service, "c6-admin-b"));
    await setProfile(service, adminBId, { app_role: "admin" });

    ({
      id: standardCId,
      email: standardCEmail,
      client: standardC,
    } = await createSignedInPerson(service, "c6-standard-c"));
  });

  afterAll(async () => {
    for (const id of [adminBId, standardCId]) {
      await deleteTestUser(service, id);
    }
  });

  it("refuses an admin who deactivates themselves or changes their own App Role", async () => {
    const { count } = await service
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("app_role", "admin")
      .eq("is_active", true)
      .is("deleted_at", null);
    expect(count ?? 0).toBeGreaterThanOrEqual(2);

    const { error } = await adminA.rpc("deactivate_user", { p_user_id: adminAId });

    expect(error?.code).toBe("ACC04");

    const { app_role, updated_at } = await profileOf(adminAId);
    const demotion = await adminA.rpc("update_user_app_role", {
      p_user_id: adminAId,
      p_new_role: "standard",
      p_expected_updated_at: updated_at,
    });
    expect(demotion.error?.code).toBe("ACC03");
    expect(await profileOf(adminAId)).toEqual({ app_role, is_active: true, updated_at });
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
      .select("actor_id, action, entity_type, entity_id, before_data, after_data")
      .eq("action", "user.deactivated")
      .eq("entity_id", await publicIdOf(service, "profiles", adminBId))
      .order("created_at", { ascending: false })
      .limit(1);
    expect(audit?.length ?? 0).toBe(1);
    expect(audit?.[0]).toMatchObject({
      actor_id: adminAId,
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
      .select("actor_id, action, entity_type, entity_id, after_data")
      .eq("action", "user.reactivated")
      .eq("entity_id", await publicIdOf(service, "profiles", adminBId))
      .order("created_at", { ascending: false })
      .limit(1);
    expect(audit?.length ?? 0).toBe(1);
    expect(audit?.[0]).toMatchObject({
      actor_id: adminAId,
      entity_type: "user",
      after_data: { is_active: true },
    });
  });

  it("waits for whoever is demoting the caller, and then refuses the call", async () => {
    const demoted = await createSignedInPerson(service, "c6-demoted-admin");
    await setProfile(service, demoted.id, { app_role: "admin" });
    try {
      const demotion = commitOnceSomeoneWaits(`
        set local app.bypass_columns = 'app_role';
        update public.profiles set app_role = 'standard' where id = '${demoted.id}'
      `);
      const [{ error }] = await Promise.all([
        vi
          .waitUntil(isHoldingItsLocks, { timeout: 5_000 })
          .then(() => demoted.client.rpc("deactivate_user", { p_user_id: adminBId })),
        demotion,
      ]);
      expect(error?.code).toBe("42501");
      expect((await profileOf(adminBId)).is_active).toBe(true);
    } finally {
      await deleteTestUser(service, demoted.id);
    }
  });

  it.each([
    ["deactivate_user", "is_active = false, deactivated_at = now()"],
    ["reactivate_user", "is_active = true, deactivated_at = null"],
  ])("%s that waited for the same change adds no second audit row", async (name, change) => {
    const { data: person, error: created } = await service.auth.admin.createUser({
      email: `c6-raced-${name}-${randomUUID()}@example.test`,
      email_confirm: true,
    });
    if (created) throw created;
    const id = person.user.id;
    try {
      if (name === "reactivate_user") {
        expect((await adminA.rpc("deactivate_user", { p_user_id: id })).error).toBeNull();
      }
      const audits = async () =>
        (
          await service
            .from("audit_logs")
            .select("action")
            .eq("entity_id", await publicIdOf(service, "profiles", id))
        ).data;
      const before = await audits();
      const otherAdmin = commitOnceSomeoneWaits(`
        set local app.bypass_columns = 'is_active,deactivated_at';
        update public.profiles set ${change} where id = '${id}'
      `);
      await vi.waitUntil(isHoldingItsLocks, { timeout: 5_000 });
      const { data } = await adminA.rpc(name, { p_user_id: id });
      await otherAdmin;
      expect(data?.status).toBe("no_change");
      expect(await audits()).toEqual(before);
    } finally {
      await deleteTestUser(service, id);
    }
  });

  it("ends the sessions, pending links and pending codes for good, even after a reactivation", async () => {
    const email = standardCEmail;
    const newRecovery = async () => {
      const { data, error } = await service.auth.admin.generateLink({ type: "recovery", email });
      if (error) throw error;
      return data.properties;
    };
    const open = (tokenHash: string) =>
      visitorClient().auth.verifyOtp({ type: "recovery", token_hash: tokenHash });

    expect((await standardC.auth.refreshSession()).error).toBeNull();
    expect((await open((await newRecovery()).hashed_token)).error).toBeNull();
    const pending = await newRecovery();

    const deactivated = await adminA.rpc("deactivate_user", { p_user_id: standardCId });
    expect(deactivated.error).toBeNull();
    expect(deactivated.data).toMatchObject({ status: "ok" });
    const suspended = visitorClient();
    expect(
      (await suspended.auth.signInWithPassword({ email, password: TEST_PASSWORD })).error,
    ).toBeNull();
    expect((await suspended.rpc("get_my_actor_id")).data).toBeNull();
    expect((await suspended.rpc("get_my_profile")).data).toMatchObject({ is_active: false });
    const reactivated = await adminA.rpc("reactivate_user", { p_user_id: standardCId });
    expect(reactivated.error).toBeNull();
    expect(reactivated.data).toMatchObject({ status: "ok" });

    expect((await standardC.auth.refreshSession()).error).not.toBeNull();
    expect((await suspended.rpc("get_my_actor_id")).data).toBeNull();
    const opened = await open(pending.hashed_token);
    expect(opened.error?.code).toBe("otp_expired");
    const typed = await visitorClient().auth.verifyOtp({
      type: "recovery",
      email,
      token: pending.email_otp,
    });
    expect(typed.error?.code).toBe("otp_expired");

    const signedInAgain = await visitorClient().auth.signInWithPassword({
      email,
      password: TEST_PASSWORD,
    });
    expect(signedInAgain.error).toBeNull();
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

  it.each(["deactivate_user", "reactivate_user"])("%s says when nobody matches", async (name) => {
    const { error } = await adminA.rpc(name, { p_user_id: randomUUID() });
    expect(error?.code).toBe("P0002");
  });

  it("keeps the admin whom an admin deactivates while losing the App Role", async () => {
    const demotion = commitOnceSomeoneWaits(`
      do $body$ begin perform private.lock_active_admins(); end $body$;
      set local app.bypass_columns = 'app_role';
      update public.profiles set app_role = 'standard' where id = '${adminAId}'
    `);
    try {
      const [{ error }] = await Promise.all([
        vi
          .waitUntil(isHoldingItsLocks, { timeout: 5_000 })
          .then(() => adminA.rpc("deactivate_user", { p_user_id: adminBId })),
        demotion,
      ]);
      expect(error?.code).toBe("42501");
      expect(await profileOf(adminBId)).toMatchObject({ is_active: true });
    } finally {
      await setProfile(service, adminAId, { app_role: "admin" });
    }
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
