import { createHash, randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import {
  workspaceRoleOf,
  ownWorkspaceId,
  publicIdOf,
  setMembership,
} from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { commitOnceSomeoneWaits, isHoldingItsLocks, runSqlLocally } from "@/tests/utils/run-sql";
import { changeAppRole, changeMemberRole, renameWorkspace } from "@/tests/utils/versioned-edits";
import { serviceClient, visitorClient } from "@/tests/utils/suite-clients";
import { createSignedInPerson, setProfile, type TestPerson } from "@/tests/utils/test-person";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

describe.skipIf(!RUN)("role-change RPCs (integration)", () => {
  const admin = serviceClient();
  let owner: TestPerson;
  let member: TestPerson;
  let otherOwner: TestPerson;
  let workspaceId: string;
  let memberPublicId: string;

  const workspaceRole = (userId: string) => workspaceRoleOf(admin, workspaceId, userId);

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

    workspaceId = await ownWorkspaceId(owner.client);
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
    await setMembership(admin, workspaceId, owner.id, "owner");
    await setMembership(admin, workspaceId, member.id, "member");
    await setMembership(admin, workspaceId, otherOwner.id, "owner");
  });

  it("records the caller, not the target, when a workspace role changes", async () => {
    const before = await auditCount();
    const { error } = await changeMemberRole(admin, owner.client, {
      workspaceId: workspaceId,
      userId: member.id,
      newRole: "admin",
    });
    expect(error).toBeNull();

    expect(await auditCount()).toBe(before + 1);
    const row = await latestAudit("workspace.member_role_changed");
    expect(row.user_id).toBe(owner.id);
    expect(row.entity_type).toBe("user");
    expect(row.entity_id).toBe(memberPublicId);
    expect(row.before_data).toEqual({
      workspace_role: "member",
      workspace_id: await publicIdOf(admin, "workspaces", workspaceId),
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

  describe("an invitation to the app that was sent before", () => {
    const code = randomUUID();
    const address = `role-invited-${RUN_ID}@example.test`;
    let invitationId: string;
    let guest: TestPerson;

    async function guestWithAddress(email: string) {
      const { data, error } = await admin
        .from("app_invitations")
        .insert({
          email: address,
          app_role: "admin",
          invited_by: owner.id,
          code_hash: `\\x${createHash("sha256").update(code).digest("hex")}`,
          expires_at: new Date(Date.now() + 86_400_000).toISOString(),
        })
        .select("id")
        .single();
      if (error) throw error;
      invitationId = data.id;
      guest = await createSignedInPerson(admin, "role-invited", email);
    }

    afterEach(async () => {
      await admin.from("app_invitations").delete().eq("id", invitationId);
      await deleteTestColleagues(admin, [guest.id]);
    });

    const changeRole = async (newRole: "admin" | "standard") =>
      expect((await changeAppRole(admin, owner.client, guest.id, newRole)).error).toBeNull();

    async function expectRefusedAsStandard() {
      const reply = await guest.client.rpc("answer_my_invitation", {
        p_code: code,
        p_accept: true,
      });
      expect(reply.error?.code).toBe("INV01");
      const { data } = await admin.from("profiles").select("app_role").eq("id", guest.id);
      expect(data).toEqual([{ app_role: "standard" }]);
    }

    it("is withdrawn, so its link never brings back the earlier role", async () => {
      await guestWithAddress(address);
      await changeRole("standard");
      const unchanged = await guest.client.rpc("get_my_invitation", { p_code: code });
      expect(unchanged.error, "the same role is not a change").toBeNull();

      await changeRole("admin");
      const { data: withdrawals } = await admin
        .from("audit_logs")
        .select("user_id, action, before_data")
        .eq("entity_id", invitationId);
      expect(withdrawals).toEqual([
        {
          user_id: owner.id,
          action: "app_invitation.withdrawn",
          before_data: { app_role: "admin" },
        },
      ]);
      await changeRole("standard");
      await expectRefusedAsStandard();
    });

    const demoteWhileItIsSent = () =>
      Promise.all([
        vi.waitUntil(isHoldingItsLocks, { timeout: 5_000 }).then(() => changeRole("standard")),
        commitOnceSomeoneWaits(
          "select pg_advisory_xact_lock(hashtextextended('app_invitations', 0))",
          `update public.app_invitations set created_at = clock_timestamp() where id = '${invitationId}'`,
        ),
      ]);

    it.each([
      ["after it was sent", () => changeRole("standard")],
      ["while it was being sent", demoteWhileItIsSent],
    ])("gives nothing to a person demoted %s who gets its address later", async (_when, demote) => {
      await guestWithAddress(`role-before-${randomUUID()}@example.test`);
      await changeRole("admin");
      await demote();
      const moved = await admin.auth.admin.updateUserById(guest.id, {
        email: address,
        email_confirm: true,
      });
      expect(moved.error).toBeNull();
      await expectRefusedAsStandard();
    });
  });

  it("rejects a workspace admin demoting an owner, even when another owner exists", async () => {
    await setMembership(admin, workspaceId, member.id, "admin");

    const { error } = await changeMemberRole(admin, member.client, {
      workspaceId: workspaceId,
      userId: otherOwner.id,
      newRole: "member",
    });
    expect(error?.code).toBe("42501");
    expect(await workspaceRole(otherOwner.id)).toBe("owner");
  });

  describe("a refused change", () => {
    let person: TestPerson;

    beforeEach(async () => {
      person = await createSignedInPerson(admin, "role-refused");
    });
    afterEach(() => deleteTestColleagues(admin, [person.id]));

    const refusals = async () => {
      const { data } = await admin
        .from("audit_logs")
        .select("entity_id, after_data")
        .eq("user_id", person.id)
        .eq("action", "access.refused")
        .order("created_at");
      return data;
    };
    const makeAppAdmin = () => setProfile(admin, person.id, { app_role: "admin" });
    const joinAsAdmin = () => setMembership(admin, workspaceId, person.id, "admin");

    it.each([
      {
        who: "a standard user promotes themself",
        prepare: async () => {},
        change: () => changeAppRole(admin, person.client, person.id, "admin"),
        about: () => person.id,
        code: "42501",
        recorded: { attempted_action: "admin-users.change-role", reason: "forbidden" },
      },
      {
        who: "an App Admin changes their own role",
        prepare: makeAppAdmin,
        change: () => changeAppRole(admin, person.client, person.id, "standard"),
        about: () => person.id,
        code: "ACC03",
        recorded: { attempted_action: "admin-users.change-role", reason: "cannot_modify_self" },
      },
      {
        who: "a workspace admin demotes an owner",
        prepare: joinAsAdmin,
        change: () =>
          changeMemberRole(admin, person.client, {
            workspaceId: workspaceId,
            userId: otherOwner.id,
            newRole: "member",
          }),
        about: () => otherOwner.id,
        code: "42501",
        recorded: { attempted_action: "workspace.change-role", reason: "forbidden" },
      },
      {
        who: "a stranger changes a role in the workspace",
        prepare: async () => {},
        change: () =>
          changeMemberRole(admin, person.client, {
            workspaceId: workspaceId,
            userId: member.id,
            newRole: "admin",
          }),
        about: () => member.id,
        code: "42501",
        recorded: { attempted_action: "workspace.change-role", reason: "forbidden" },
      },
    ])("leaves an audit row when $who", async ({ prepare, change, about, code, recorded }) => {
      await prepare();
      const { data, error, status } = await change();
      expect({ data, code: error?.code, status }).toEqual({ data: null, code, status: 403 });
      expect(await refusals()).toEqual([
        { entity_id: await publicIdOf(admin, "profiles", about()), after_data: recorded },
      ]);
    });

    it.each([
      {
        where: "the app",
        prepare: makeAppAdmin,
        change: (userId: string) =>
          person.client.rpc("update_user_app_role", {
            p_user_id: userId,
            p_new_role: "admin",
            p_expected_updated_at: new Date().toISOString(),
          }),
        attempted_action: "admin-users.change-role",
      },
      {
        where: "the workspace",
        prepare: joinAsAdmin,
        change: (userId: string) =>
          changeMemberRole(admin, person.client, {
            workspaceId: workspaceId,
            userId,
            newRole: "member",
          }),
        attempted_action: "workspace.change-role",
      },
    ])(
      "leaves an audit row for a person who is not in $where",
      async ({ prepare, change, attempted_action }) => {
        await prepare();
        const nobody = randomUUID();
        const { error, status } = await change(nobody);
        expect({ code: error?.code, status }).toEqual({ code: "P0002", status: 403 });
        expect(await refusals()).toEqual([
          { entity_id: nobody, after_data: { attempted_action, reason: "target_not_found" } },
        ]);
      },
    );

    it("counts each kind of refusal apart", async () => {
      const others = Array.from({ length: 11 }, () => ({
        user_id: person.id,
        action: "access.refused",
        entity_type: "user",
        after_data: { attempted_action: "admin-users.reset-password" },
      }));
      expect((await admin.from("audit_logs").insert(others)).error).toBeNull();
      await changeAppRole(admin, person.client, person.id, "admin");
      expect(await refusals()).toHaveLength(12);
    });

    it("stops recording a flood, and still refuses each try", async () => {
      await makeAppAdmin();
      const refuse = async () => {
        const { error, status } = await changeAppRole(admin, person.client, person.id, "standard");
        expect({ code: error?.code, status }).toEqual({ code: "ACC03", status: 403 });
      };
      await Promise.all(Array.from({ length: 7 }, refuse));
      await Promise.all(Array.from({ length: 7 }, refuse));
      const rows = await refusals();
      expect(rows).toHaveLength(11);
      expect(rows?.filter(({ after_data }) => after_data.further_refusals_suppressed)).toHaveLength(
        1,
      );
      const { data } = await admin.from("profiles").select("app_role").eq("id", person.id).single();
      expect(data).toEqual({ app_role: "admin" });
    });
  });

  it("lets an owner demote another owner while one remains", async () => {
    const { error } = await changeMemberRole(admin, owner.client, {
      workspaceId: workspaceId,
      userId: otherOwner.id,
      newRole: "member",
    });
    expect(error).toBeNull();
    expect(await workspaceRole(otherOwner.id)).toBe("member");
  });

  it("rejects a plain member renaming the workspace and allows a workspace admin", async () => {
    const rename = (user: TestPerson, name: string) =>
      renameWorkspace(admin, user.client, workspaceId, name);

    expect((await rename(member, "Renamed by member")).error?.code).toBe("42501");

    await setMembership(admin, workspaceId, member.id, "admin");
    const allowed = await rename(member, "Renamed by admin");
    expect(allowed.error).toBeNull();
    expect(allowed.data).toMatchObject({ id: workspaceId, name: "Renamed by admin" });
  });

  it("rejects a deactivated workspace owner whose session is still valid", async () => {
    await setProfile(admin, owner.id, {
      is_active: false,
      deactivated_at: new Date().toISOString(),
    });

    const { error } = await changeMemberRole(admin, owner.client, {
      workspaceId: workspaceId,
      userId: member.id,
      newRole: "admin",
    });
    expect(error?.code).toBe("28000");

    expect(await workspaceRole(member.id)).toBe("member");
  });

  describe("the first admin, made by who runs the database", () => {
    const promote = (email: string) => runSqlLocally(`select private.promote_to_admin('${email}')`);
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
        where has_function_privilege(role, 'private.promote_to_admin(text)', 'execute')
      `);
      expect(callers).toBe("");
    });
  });
});
