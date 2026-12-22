/**
 * Organization and role RPCs: who may call them, and the audit row names the actor.
 *
 * @priority P0 - security-critical: privilege changes by a deactivated caller
 * @type Integration (real local Supabase)
 * @gate process.env.SUPABASE_INTEGRATION === "1"
 *
 * A deactivated user keeps a valid JWT until it expires, so the RPC itself has to
 * reject them. Env vars match multi-user-rls.integration.test.ts.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const SUPABASE_URL = process.env.SUPABASE_URL ?? "http://127.0.0.1:54321";
const PUBLISHABLE_KEY =
  process.env.SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const PASSWORD = "Ab12345678.";
const RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

interface TestUser {
  client: SupabaseClient;
  userId: string;
}

describe.skipIf(!RUN)("role-change RPCs (integration)", () => {
  let admin: SupabaseClient;
  let owner: TestUser;
  let member: TestUser;
  let otherOwner: TestUser;
  let orgId: string;

  async function createTestUser(label: string): Promise<TestUser> {
    const client = createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await client.auth.signUp({
      email: `role-${label}-${RUN_ID}@example.com`,
      password: PASSWORD,
    });
    if (error || !data.user || !data.session) {
      throw new Error(`signUp failed for ${label}: ${error?.message ?? "no session returned"}`);
    }
    return { client, userId: data.user.id };
  }

  async function updateProfile(userId: string, values: Record<string, unknown>) {
    const { error } = await admin.from("profiles").update(values).eq("id", userId);
    if (error) throw new Error(`profile fixture update failed: ${error.message}`);
  }

  async function orgRole(userId: string) {
    const { data, error } = await admin
      .from("profiles")
      .select("org_role")
      .eq("id", userId)
      .single();
    if (error) throw new Error(`org role lookup failed: ${error.message}`);
    return data.org_role;
  }

  async function latestAudit(action: string) {
    const { data, error } = await admin
      .from("audit_logs")
      .select("user_id, entity_id, entity_type, before_data, after_data")
      .eq("action", action)
      .eq("entity_id", member.userId)
      .order("created_at", { ascending: false })
      .limit(1)
      .single();
    if (error) throw new Error(`audit row not found for ${action}: ${error.message}`);
    return data;
  }

  async function auditCount() {
    const { count, error } = await admin
      .from("audit_logs")
      .select("id", { count: "exact", head: true })
      .eq("entity_id", member.userId);
    if (error) throw new Error(`audit count failed: ${error.message}`);
    return count ?? 0;
  }

  beforeAll(async () => {
    admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    [owner, member, otherOwner] = await Promise.all([
      createTestUser("owner"),
      createTestUser("member"),
      createTestUser("other-owner"),
    ]);

    const { data, error } = await admin
      .from("profiles")
      .select("organization_id")
      .eq("id", owner.userId)
      .single();
    if (error) throw new Error(`owner org lookup failed: ${error.message}`);
    orgId = data.organization_id;

    await updateProfile(member.userId, { organization_id: orgId, org_role: "member" });
  });

  afterAll(async () => {
    for (const user of [owner, member, otherOwner]) {
      if (user) await admin.auth.admin.deleteUser(user.userId);
    }
  });

  it("records the caller, not the target, when an org role changes", async () => {
    const before = await auditCount();
    const { error } = await owner.client.rpc("update_member_role", {
      p_user_id: member.userId,
      p_new_role: "admin",
      p_org_id: orgId,
    });
    expect(error).toBeNull();

    expect(await auditCount()).toBe(before + 1);
    const row = await latestAudit("user.role_changed");
    expect(row.user_id).toBe(owner.userId);
    expect(row.entity_type).toBe("user");
    expect(row.entity_id).toBe(member.userId);
    expect(row.before_data).toEqual({ org_role: "member", org_id: orgId });
  });

  it("records the caller, not the target, when an app role changes", async () => {
    await updateProfile(owner.userId, { app_role: "admin" });

    const before = await auditCount();
    const { error } = await owner.client.rpc("update_user_app_role", {
      p_user_id: member.userId,
      p_new_role: "admin",
    });
    expect(error).toBeNull();

    expect(await auditCount()).toBe(before + 1);
    const row = await latestAudit("user.role_changed");
    expect(row.user_id).toBe(owner.userId);
    expect(row.entity_id).toBe(member.userId);
    expect(row.before_data).toEqual({ app_role: "standard" });
    expect(row.after_data).toEqual({ app_role: "admin" });
  });

  it("rejects an org admin demoting an owner, even when another owner exists", async () => {
    await updateProfile(otherOwner.userId, { organization_id: orgId, org_role: "owner" });
    await updateProfile(member.userId, { org_role: "admin" });

    const { error } = await member.client.rpc("update_member_role", {
      p_user_id: otherOwner.userId,
      p_new_role: "member",
      p_org_id: orgId,
    });
    expect(error?.code).toBe("42501");
    expect(await orgRole(otherOwner.userId)).toBe("owner");
  });

  it("lets an owner demote another owner while one remains", async () => {
    const { error } = await owner.client.rpc("update_member_role", {
      p_user_id: otherOwner.userId,
      p_new_role: "member",
      p_org_id: orgId,
    });
    expect(error).toBeNull();
    expect(await orgRole(otherOwner.userId)).toBe("member");
  });

  it("rejects a plain member renaming the organization and allows an org admin", async () => {
    const rename = (user: TestUser, name: string) =>
      user.client.rpc("update_my_organization_name", { p_name: name });

    expect((await rename(otherOwner, "Renamed by member")).error?.code).toBe("42501");

    const allowed = await rename(member, "Renamed by admin");
    expect(allowed.error).toBeNull();
    expect(allowed.data).toMatchObject({ id: orgId, name: "Renamed by admin" });
  });

  it("rejects a deactivated org owner whose session is still valid", async () => {
    await updateProfile(owner.userId, {
      is_active: false,
      deactivated_at: new Date().toISOString(),
    });

    const { error } = await owner.client.rpc("update_member_role", {
      p_user_id: member.userId,
      p_new_role: "member",
      p_org_id: orgId,
    });
    expect(error?.code).toBe("42501");

    expect(await orgRole(member.userId)).toBe("admin");
  });
});
