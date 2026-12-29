import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import { orgRoleOf, ownOrganizationId, publicIdOf, setMembership } from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { commitOnceSomeoneWaits, isHoldingItsLocks, runSqlLocally } from "@/tests/utils/run-sql";
import { changeAppRole, changeMemberRole, renameOrganization } from "@/tests/utils/versioned-edits";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const SUPABASE_URL = suiteAddress("SUPABASE_URL");
const PUBLISHABLE_KEY =
  process.env.SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const PASSWORD = "Password123!";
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
  let memberPublicId: string;

  async function createTestUser(label: string): Promise<TestUser> {
    const client = createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await client.auth.signUp({
      email: `role-${label}-${RUN_ID}@example.test`,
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

  const orgRole = (userId: string) => orgRoleOf(admin, orgId, userId);

  async function latestAudit(action: string) {
    const { data, error } = await admin
      .from("audit_logs")
      .select("user_id, entity_id, entity_type, before_data, after_data")
      .eq("action", action)
      .eq("entity_id", memberPublicId)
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
      .eq("entity_id", memberPublicId);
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

    orgId = await ownOrganizationId(owner.client);
    memberPublicId = await publicIdOf(admin, "profiles", member.userId);
  });

  afterAll(() =>
    deleteTestColleagues(
      admin,
      [owner, member, otherOwner].map((user) => user?.userId),
    ),
  );

  beforeEach(async () => {
    await updateProfile(owner.userId, { app_role: "admin", is_active: true, deactivated_at: null });
    await updateProfile(member.userId, { app_role: "standard" });
    await updateProfile(otherOwner.userId, { app_role: "standard" });
    await setMembership(admin, orgId, owner.userId, "owner");
    await setMembership(admin, orgId, member.userId, "member");
    await setMembership(admin, orgId, otherOwner.userId, "owner");
  });

  it("records the caller, not the target, when an org role changes", async () => {
    const before = await auditCount();
    const { error } = await changeMemberRole(admin, owner.client, {
      organizationId: orgId,
      userId: member.userId,
      newRole: "admin",
    });
    expect(error).toBeNull();

    expect(await auditCount()).toBe(before + 1);
    const row = await latestAudit("organization.member_role_changed");
    expect(row.user_id).toBe(owner.userId);
    expect(row.entity_type).toBe("user");
    expect(row.entity_id).toBe(memberPublicId);
    expect(row.before_data).toEqual({
      org_role: "member",
      org_id: await publicIdOf(admin, "organizations", orgId),
    });
  });

  it("records the caller, not the target, when an app role changes", async () => {
    const before = await auditCount();
    const { error } = await changeAppRole(admin, owner.client, member.userId, "admin");
    expect(error).toBeNull();

    expect(await auditCount()).toBe(before + 1);
    const row = await latestAudit("user.role_changed");
    expect(row.user_id).toBe(owner.userId);
    expect(row.entity_id).toBe(memberPublicId);
    expect(row.before_data).toEqual({ app_role: "standard" });
    expect(row.after_data).toEqual({ app_role: "admin" });
  });

  it("changes nothing when the user already has the role", async () => {
    await updateProfile(member.userId, { app_role: "admin" });
    const before = await auditCount();
    const profile = () => admin.from("profiles").select("updated_at").eq("id", member.userId);
    const { data } = await profile();
    const { error } = await changeAppRole(admin, owner.client, member.userId, "admin");
    expect(error).toBeNull();
    expect((await profile()).data).toEqual(data);
    expect(await auditCount()).toBe(before);
  });

  it("refuses the change of an admin who lost the role while waiting", async () => {
    const demotion = commitOnceSomeoneWaits(`
      select 1 from public.profiles where id = '${otherOwner.userId}' for update;
      set local app.bypass_columns = 'app_role';
      update public.profiles set app_role = 'standard' where id = '${owner.userId}'
    `);
    const [change] = await Promise.all([
      vi
        .waitUntil(isHoldingItsLocks, { timeout: 5_000 })
        .then(() => changeAppRole(admin, owner.client, otherOwner.userId, "admin")),
      demotion,
    ]);
    expect(change.error?.code).toBe("42501");
    const target = await admin.from("profiles").select("app_role").eq("id", otherOwner.userId);
    expect(target.data).toEqual([{ app_role: "standard" }]);
  });

  it("cancels the links and codes sent to a user before they became an admin", async () => {
    const email = `role-other-owner-${RUN_ID}@example.test`;
    const newLink = async () => {
      const { data, error } = await admin.auth.admin.generateLink({ type: "recovery", email });
      if (error) throw new Error(`recovery link failed: ${error.message}`);
      return data.properties;
    };
    const visitor = () =>
      createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
      }).auth;
    const before = await newLink();

    const { error } = await changeAppRole(admin, owner.client, otherOwner.userId, "admin");
    expect(error).toBeNull();

    const byLink = await visitor().verifyOtp({ type: "recovery", token_hash: before.hashed_token });
    expect(byLink.error?.code).toBe("otp_expired");
    const byCode = await visitor().verifyOtp({ type: "recovery", email, token: before.email_otp });
    expect(byCode.error?.code).toBe("otp_expired");

    const after = await newLink();
    const fresh = await visitor().verifyOtp({ type: "recovery", token_hash: after.hashed_token });
    expect(fresh.error).toBeNull();
  });

  it("rejects an org admin demoting an owner, even when another owner exists", async () => {
    await setMembership(admin, orgId, member.userId, "admin");

    const { error } = await changeMemberRole(admin, member.client, {
      organizationId: orgId,
      userId: otherOwner.userId,
      newRole: "member",
    });
    expect(error?.code).toBe("42501");
    expect(await orgRole(otherOwner.userId)).toBe("owner");
  });

  it("lets an owner demote another owner while one remains", async () => {
    const { error } = await changeMemberRole(admin, owner.client, {
      organizationId: orgId,
      userId: otherOwner.userId,
      newRole: "member",
    });
    expect(error).toBeNull();
    expect(await orgRole(otherOwner.userId)).toBe("member");
  });

  it("rejects a plain member renaming the organization and allows an org admin", async () => {
    const rename = (user: TestUser, name: string) =>
      renameOrganization(admin, user.client, orgId, name);

    expect((await rename(member, "Renamed by member")).error?.code).toBe("42501");

    await setMembership(admin, orgId, member.userId, "admin");
    const allowed = await rename(member, "Renamed by admin");
    expect(allowed.error).toBeNull();
    expect(allowed.data).toMatchObject({ id: orgId, name: "Renamed by admin" });
  });

  it("rejects a deactivated org owner whose session is still valid", async () => {
    await updateProfile(owner.userId, {
      is_active: false,
      deactivated_at: new Date().toISOString(),
    });

    const { error } = await changeMemberRole(admin, owner.client, {
      organizationId: orgId,
      userId: member.userId,
      newRole: "admin",
    });
    expect(error?.code).toBe("28000");

    expect(await orgRole(member.userId)).toBe("member");
  });

  describe("the first admin, made by who runs the database", () => {
    const promote = (email: string) =>
      runSqlLocally(`select identity_private.promote_to_admin('${email}')`);
    const appRole = async (userId: string) => {
      const { data } = await admin.from("profiles").select("app_role").eq("id", userId).single();
      return data?.app_role;
    };

    it("promotes one confirmed login, cancels its pending link and leaves an audit row", async () => {
      const email = `role-member-${RUN_ID}@example.test`;
      const link = await admin.auth.admin.generateLink({ type: "recovery", email });
      if (link.error) throw link.error;
      const before = await auditCount();

      expect(promote(` ${email.toUpperCase()} `)).toBe(member.userId);

      expect(await appRole(member.userId)).toBe("admin");
      expect(await auditCount()).toBe(before + 1);
      expect(await latestAudit("user.role_changed")).toMatchObject({
        user_id: null,
        before_data: { app_role: "standard" },
        after_data: { app_role: "admin" },
      });
      const opened = await createClient(SUPABASE_URL, PUBLISHABLE_KEY).auth.verifyOtp({
        type: "recovery",
        token_hash: link.data.properties.hashed_token,
      });
      expect(opened.error?.code).toBe("otp_expired");
      expect(() => promote(email)).toThrow("query returned no rows");
    });

    it("never promotes an account left behind by a login that shares its address", async () => {
      const email = `role-other-owner-${RUN_ID}@example.test`;
      await updateProfile(member.userId, { email });
      expect(promote(email)).toBe(otherOwner.userId);
      expect(await appRole(member.userId)).toBe("standard");
      await updateProfile(member.userId, { email: `role-member-${RUN_ID}@example.test` });
    });

    it("refuses an address that nobody confirmed", async () => {
      const email = `role-unconfirmed-${RUN_ID}@example.test`;
      const { data, error } = await admin.auth.admin.createUser({ email });
      if (error) throw error;
      expect(() => promote(email)).toThrow("query returned no rows");
      await deleteTestColleagues(admin, [data.user.id]);
    });

    it("cannot be called by the server or by a browser", () => {
      const callers = runSqlLocally(`
        select role from unnest(array['anon', 'authenticated', 'service_role']) role
        where has_function_privilege(role, 'identity_private.promote_to_admin(text)', 'execute')
      `);
      expect(callers).toBe("");
    });
  });
});
