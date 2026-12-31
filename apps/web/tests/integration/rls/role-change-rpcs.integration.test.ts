import { createHash, randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import { orgRoleOf, ownOrganizationId, publicIdOf, setMembership } from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { commitOnceSomeoneWaits, isHoldingItsLocks, runSqlLocally } from "@/tests/utils/run-sql";
import { changeAppRole, changeMemberRole, renameOrganization } from "@/tests/utils/versioned-edits";
import { serviceClient, visitorClient } from "@/tests/utils/suite-clients";
import { createSignedInPerson, setProfile, type TestPerson } from "@/tests/utils/test-person";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

describe.skipIf(!RUN)("role-change RPCs (integration)", () => {
  const admin = serviceClient();
  let owner: TestPerson;
  let member: TestPerson;
  let otherOwner: TestPerson;
  let orgId: string;
  let memberPublicId: string;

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

  async function newLink(email: string) {
    const { data, error } = await admin.auth.admin.generateLink({ type: "recovery", email });
    if (error) throw new Error(`recovery link failed: ${error.message}`);
    return data.properties;
  }

  beforeAll(async () => {
    [owner, member, otherOwner] = await Promise.all([
      createSignedInPerson(admin, "role-owner"),
      createSignedInPerson(admin, "role-member"),
      createSignedInPerson(admin, "role-other-owner"),
    ]);

    orgId = await ownOrganizationId(owner.client);
    memberPublicId = await publicIdOf(admin, "profiles", member.id);
  });

  afterAll(() =>
    deleteTestColleagues(
      admin,
      [owner, member, otherOwner].map((user) => user?.id),
    ),
  );

  beforeEach(async () => {
    await setProfile(admin, owner.id, { app_role: "admin", is_active: true, deactivated_at: null });
    await setProfile(admin, member.id, { app_role: "standard" });
    await setProfile(admin, otherOwner.id, { app_role: "standard" });
    await setMembership(admin, orgId, owner.id, "owner");
    await setMembership(admin, orgId, member.id, "member");
    await setMembership(admin, orgId, otherOwner.id, "owner");
  });

  it("records the caller, not the target, when an org role changes", async () => {
    const before = await auditCount();
    const { error } = await changeMemberRole(admin, owner.client, {
      organizationId: orgId,
      userId: member.id,
      newRole: "admin",
    });
    expect(error).toBeNull();

    expect(await auditCount()).toBe(before + 1);
    const row = await latestAudit("organization.member_role_changed");
    expect(row.user_id).toBe(owner.id);
    expect(row.entity_type).toBe("user");
    expect(row.entity_id).toBe(memberPublicId);
    expect(row.before_data).toEqual({
      org_role: "member",
      org_id: await publicIdOf(admin, "organizations", orgId),
    });
  });

  it("records the caller, not the target, when an app role changes", async () => {
    const before = await auditCount();
    const { error } = await changeAppRole(admin, owner.client, member.id, "admin");
    expect(error).toBeNull();

    expect(await auditCount()).toBe(before + 1);
    const row = await latestAudit("user.role_changed");
    expect(row.user_id).toBe(owner.id);
    expect(row.entity_id).toBe(memberPublicId);
    expect(row.before_data).toEqual({ app_role: "standard" });
    expect(row.after_data).toEqual({ app_role: "admin" });
  });

  it("changes nothing when the user already has the role", async () => {
    await setProfile(admin, member.id, { app_role: "admin" });
    const before = await auditCount();
    const profile = () => admin.from("profiles").select("updated_at").eq("id", member.id);
    const { data } = await profile();
    const link = await newLink(member.email);
    const { error } = await changeAppRole(admin, owner.client, member.id, "admin");
    expect(error).toBeNull();
    expect((await profile()).data).toEqual(data);
    expect(await auditCount()).toBe(before);
    const opened = await visitorClient().auth.verifyOtp({
      type: "recovery",
      token_hash: link.hashed_token,
    });
    expect(opened.error).toBeNull();
  });

  it("refuses the change of an admin who lost the role while waiting", async () => {
    const demotion = commitOnceSomeoneWaits(`
      select 1 from public.profiles where id = '${otherOwner.id}' for update;
      set local app.bypass_columns = 'app_role';
      update public.profiles set app_role = 'standard' where id = '${owner.id}'
    `);
    const [change] = await Promise.all([
      vi
        .waitUntil(isHoldingItsLocks, { timeout: 5_000 })
        .then(() => changeAppRole(admin, owner.client, otherOwner.id, "admin")),
      demotion,
    ]);
    expect(change.error?.code).toBe("42501");
    const target = await admin.from("profiles").select("app_role").eq("id", otherOwner.id);
    expect(target.data).toEqual([{ app_role: "standard" }]);
  });

  it("cancels the links and codes sent to a user before they became an admin", async () => {
    const { email } = otherOwner;
    const visitor = () => visitorClient().auth;
    const before = await newLink(email);

    const { error } = await changeAppRole(admin, owner.client, otherOwner.id, "admin");
    expect(error).toBeNull();

    const byLink = await visitor().verifyOtp({ type: "recovery", token_hash: before.hashed_token });
    expect(byLink.error?.code).toBe("otp_expired");
    const byCode = await visitor().verifyOtp({ type: "recovery", email, token: before.email_otp });
    expect(byCode.error?.code).toBe("otp_expired");

    const after = await newLink(email);
    const fresh = await visitor().verifyOtp({ type: "recovery", token_hash: after.hashed_token });
    expect(fresh.error).toBeNull();
  });

  it("withdraws the pending invitation of the person, so an old link never brings back a role", async () => {
    const code = randomUUID();
    const email = `role-invited-${RUN_ID}@example.test`;
    const { data: invitation } = await admin
      .from("app_invitations")
      .insert({
        email,
        app_role: "admin",
        invited_by: owner.id,
        code_hash: `\\x${createHash("sha256").update(code).digest("hex")}`,
        expires_at: new Date(Date.now() + 86_400_000).toISOString(),
      })
      .select("id")
      .single();
    const guest = await createSignedInPerson(admin, "role-invited", email);
    const readInvitation = () => guest.client.rpc("get_my_invitation", { p_code: code });
    await changeAppRole(admin, owner.client, guest.id, "standard");
    expect((await readInvitation()).error, "the same role is not a change").toBeNull();

    await changeAppRole(admin, owner.client, guest.id, "admin");
    const demotion = await changeAppRole(admin, owner.client, guest.id, "standard");
    expect(demotion.error).toBeNull();
    const accepted = await guest.client.rpc("answer_my_invitation", {
      p_code: code,
      p_accept: true,
    });
    expect(accepted.error?.code).toBe("INV01");
    const { data: profile } = await admin.from("profiles").select("app_role").eq("id", guest.id);
    expect(profile).toEqual([{ app_role: "standard" }]);
    const { data: withdrawals } = await admin
      .from("audit_logs")
      .select("user_id, action, before_data")
      .eq("entity_id", invitation!.id);
    expect(withdrawals).toEqual([
      { user_id: owner.id, action: "app_invitation.withdrawn", before_data: { app_role: "admin" } },
    ]);
    await admin.from("app_invitations").delete().eq("id", invitation!.id);
    await deleteTestColleagues(admin, [guest.id]);
  });

  it("rejects an org admin demoting an owner, even when another owner exists", async () => {
    await setMembership(admin, orgId, member.id, "admin");

    const { error } = await changeMemberRole(admin, member.client, {
      organizationId: orgId,
      userId: otherOwner.id,
      newRole: "member",
    });
    expect(error?.code).toBe("42501");
    expect(await orgRole(otherOwner.id)).toBe("owner");
  });

  it("lets an owner demote another owner while one remains", async () => {
    const { error } = await changeMemberRole(admin, owner.client, {
      organizationId: orgId,
      userId: otherOwner.id,
      newRole: "member",
    });
    expect(error).toBeNull();
    expect(await orgRole(otherOwner.id)).toBe("member");
  });

  it("rejects a plain member renaming the organization and allows an org admin", async () => {
    const rename = (user: TestPerson, name: string) =>
      renameOrganization(admin, user.client, orgId, name);

    expect((await rename(member, "Renamed by member")).error?.code).toBe("42501");

    await setMembership(admin, orgId, member.id, "admin");
    const allowed = await rename(member, "Renamed by admin");
    expect(allowed.error).toBeNull();
    expect(allowed.data).toMatchObject({ id: orgId, name: "Renamed by admin" });
  });

  it("rejects a deactivated org owner whose session is still valid", async () => {
    await setProfile(admin, owner.id, {
      is_active: false,
      deactivated_at: new Date().toISOString(),
    });

    const { error } = await changeMemberRole(admin, owner.client, {
      organizationId: orgId,
      userId: member.id,
      newRole: "admin",
    });
    expect(error?.code).toBe("28000");

    expect(await orgRole(member.id)).toBe("member");
  });

  describe("the first admin, made by who runs the database", () => {
    const promote = (email: string) =>
      runSqlLocally(`select identity_private.promote_to_admin('${email}')`);
    const appRole = async (userId: string) => {
      const { data } = await admin.from("profiles").select("app_role").eq("id", userId).single();
      return data?.app_role;
    };

    it("promotes one confirmed login, cancels its pending link and leaves an audit row", async () => {
      const { email } = member;
      const link = await newLink(email);
      const before = await auditCount();

      expect(promote(` ${email.toUpperCase()} `)).toBe(member.id);

      expect(await appRole(member.id)).toBe("admin");
      expect(await auditCount()).toBe(before + 1);
      expect(await latestAudit("user.role_changed")).toMatchObject({
        user_id: null,
        before_data: { app_role: "standard" },
        after_data: { app_role: "admin" },
      });
      const opened = await visitorClient().auth.verifyOtp({
        type: "recovery",
        token_hash: link.hashed_token,
      });
      expect(opened.error?.code).toBe("otp_expired");
      expect(() => promote(email)).toThrow("query returned no rows");
    });

    it("never promotes an account left behind by a login that shares its address", async () => {
      const { email } = otherOwner;
      await setProfile(admin, member.id, { email });
      expect(promote(email)).toBe(otherOwner.id);
      expect(await appRole(member.id)).toBe("standard");
      await setProfile(admin, member.id, { email: member.email });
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
