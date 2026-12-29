import { createHash, randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import { orgRoleOf, ownOrganizationId, publicIdOf, setMembership } from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { commitOnceSomeoneWaits, isHoldingItsLocks, runSqlLocally } from "@/tests/utils/run-sql";
import { createSignedInPerson, type TestPerson } from "@/tests/utils/test-person";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const SUPABASE_URL = suiteAddress("SUPABASE_URL");
const DENIED = "42501";
const CLOSED = "INV01";
const FOR_ANOTHER = "INV02";

const newClient = (key: string | undefined) =>
  createClient(SUPABASE_URL, key || "unset", {
    auth: { persistSession: false, autoRefreshToken: false },
  });

describe.skipIf(!RUN)("invitations to an organization (integration)", () => {
  const service = newClient(process.env.SUPABASE_SERVICE_ROLE_KEY);
  const people: TestPerson[] = [];
  const organizationIds: string[] = [];
  let organizationId: string;
  let owner: TestPerson;
  let admin: TestPerson;
  let member: TestPerson;
  let guest: TestPerson;

  async function createPerson(label: string): Promise<TestPerson> {
    const person = await createSignedInPerson(service, label);
    people.push(person);
    return person;
  }

  beforeEach(async () => {
    organizationId = randomUUID();
    organizationIds.push(organizationId);
    const { error } = await service
      .from("organizations")
      .insert({ id: organizationId, name: "Acme" });
    if (error) throw new Error(`organization fixture failed: ${error.message}`);
    [owner, admin, member, guest] = (await Promise.all(
      ["owner", "admin", "member", "guest"].map(createPerson),
    )) as [TestPerson, TestPerson, TestPerson, TestPerson];
    const joined = await service.from("organization_members").insert([
      { organization_id: organizationId, user_id: owner.id, org_role: "owner" },
      { organization_id: organizationId, user_id: admin.id, org_role: "admin" },
      { organization_id: organizationId, user_id: member.id, org_role: "member" },
    ]);
    if (joined.error) throw new Error(`membership fixture failed: ${joined.error.message}`);
  });

  afterAll(async () => {
    await deleteTestColleagues(
      service,
      people.map(({ id }) => id),
    );
    await service.from("organizations").delete().in("id", organizationIds);
  });

  const invite = (caller: TestPerson, orgRole = "member", email = guest.email) =>
    caller.client.rpc("invite_to_organization", {
      p_org_id: organizationId,
      p_email: email,
      p_org_role: orgRole,
    });

  async function codeFrom(caller: TestPerson, orgRole?: string, email?: string): Promise<string> {
    const { data, error } = await invite(caller, orgRole, email);
    if (error) throw new Error(`invite failed: ${error.message}`);
    return data.code;
  }

  const read = (person: TestPerson, code: string) =>
    person.client.rpc("get_my_invitation", { p_code: code });
  const answer = (person: TestPerson, code: string, accept = true) =>
    person.client.rpc("answer_my_invitation", { p_code: code, p_accept: accept });
  const pending = (caller: TestPerson) =>
    caller.client.rpc("get_organization_invitations", { p_org_id: organizationId });
  const revoke = (caller: TestPerson, id: string) =>
    caller.client.rpc("revoke_organization_invitation", {
      p_org_id: organizationId,
      p_invitation_id: id,
    });
  const roleOf = (person: TestPerson) => orgRoleOf(service, organizationId, person.id);

  it.each(["closed profile", "retired login"])(
    "cannot grant membership through a pending invitation from an inviter with a %s",
    async (state) => {
      const code = await codeFrom(admin);
      expect((await read(guest, code)).error).toBeNull();
      const { error } =
        state === "closed profile"
          ? await service
              .from("profiles")
              .update({ deleted_at: new Date().toISOString() })
              .eq("id", admin.id)
          : await service.auth.admin.deleteUser(admin.id);
      expect(error).toBeNull();
      expect((await answer(guest, code)).error?.code).toBe(CLOSED);
      expect(await roleOf(guest)).toBeNull();
    },
  );

  const pretendSent = ({
    emails,
    from = organizationId,
    ago = "0 hours",
  }: {
    emails: string[];
    from?: string;
    ago?: string;
  }) =>
    runSqlLocally(`
      insert into public.organization_invitations
        (organization_id, email, org_role, code_hash, expires_at, revoked_at, created_at)
      values ${emails
        .map(
          (email) =>
            `('${from}', '${email}', 'member', sha256('${randomUUID()}'), now(), now(), now() - interval '${ago}')`,
        )
        .join(", ")}
    `);
  const strangers = (count: number) =>
    Array.from({ length: count }, () => `${randomUUID()}@example.test`);
  const guestTimes = (count: number) => Array.from({ length: count }, () => guest.email);

  async function anotherOrganization(): Promise<string> {
    const id = randomUUID();
    organizationIds.push(id);
    const { error } = await service.from("organizations").insert({ id, name: "Other" });
    if (error) throw new Error(`organization fixture failed: ${error.message}`);
    return id;
  }

  async function auditActions() {
    const { data } = await service
      .from("audit_logs")
      .select("user_id, action")
      .match({
        entity_type: "organization",
        entity_id: await publicIdOf(service, "organizations", organizationId),
      })
      .order("created_at");
    return data;
  }

  it("lets the invited person see who invites them and to what, and join with that role", async () => {
    const code = await codeFrom(owner, "admin", `  ${guest.email.toUpperCase()} `);
    expect((await read(guest, code)).data).toEqual({
      organization_name: "Acme",
      org_role: "admin",
      invited_by: owner.email,
    });
    expect((await answer(guest, code)).data).toBe(
      await publicIdOf(service, "organizations", organizationId),
    );
    expect(await roleOf(guest)).toBe("admin");
    expect((await pending(owner)).data).toEqual([]);
    expect(await auditActions()).toEqual([
      { user_id: owner.id, action: "organization.invitation_created" },
      { user_id: guest.id, action: "organization.member_joined" },
    ]);
  });

  it("creates no organization of their own for a person who only accepts", async () => {
    await answer(guest, await codeFrom(owner));
    expect((await guest.client.rpc("open_my_organization")).data).toBe(
      await publicIdOf(service, "organizations", organizationId),
    );
    expect((await guest.client.rpc("get_my_organizations")).data).toHaveLength(1);
  });

  it("closes with a refusal, which leaves the person free to have their own", async () => {
    const code = await codeFrom(owner);
    expect((await answer(guest, code, false)).data).toBeNull();
    expect(await roleOf(guest)).toBeNull();
    expect((await answer(guest, code)).error?.code).toBe(CLOSED);
    expect((await auditActions())?.at(-1)).toEqual({
      user_id: guest.id,
      action: "organization.invitation_declined",
    });
    const own = await guest.client.rpc("open_my_organization");
    expect(own.data).not.toBeNull();
    expect(own.data).not.toBe(await publicIdOf(service, "organizations", organizationId));
  });

  it("works only for the confirmed address it was sent to", async () => {
    const code = await codeFrom(owner);
    expect((await read(member, code)).error?.code).toBe(FOR_ANOTHER);
    expect((await answer(member, code)).error?.code).toBe(FOR_ANOTHER);
    runSqlLocally(`update auth.users set email_confirmed_at = null where id = '${guest.id}'`);
    expect((await answer(guest, code)).error?.code).toBe(FOR_ANOTHER);
    expect(await roleOf(guest)).toBeNull();
  });

  it("an inviter without a confirmed address replaces nothing", async () => {
    const code = await codeFrom(owner);
    runSqlLocally(`update auth.users set email_confirmed_at = null where id = '${owner.id}'`);
    expect((await invite(owner)).error?.code).toBe(DENIED);
    runSqlLocally(`update auth.users set email_confirmed_at = now() where id = '${owner.id}'`);
    expect((await read(guest, code)).error).toBeNull();
  });

  it("stores the code only as a hash", async () => {
    const code = await codeFrom(owner);
    const { data } = await service
      .from("organization_invitations")
      .select("*")
      .eq("organization_id", organizationId);
    expect(data).toHaveLength(1);
    expect(data![0].code_hash).toBe(`\\x${createHash("sha256").update(code).digest("hex")}`);
    expect(JSON.stringify(data)).not.toContain(code);
    expect((await owner.client.from("organization_invitations").select("id")).error?.code).toBe(
      DENIED,
    );
  });

  it.each([
    [
      "expired",
      "update organization_invitations set expires_at = now() where organization_id = $1",
    ],
    [
      "from a person who left",
      "update organization_members set deleted_at = now() where user_id = $2",
    ],
    [
      "from a person now without the right",
      "update organization_members set org_role = 'member' where user_id = $2",
    ],
    [
      "from a deactivated person",
      "set local app.bypass_columns = 'is_active,deactivated_at'; update profiles set is_active = false, deactivated_at = now() where id = $2",
    ],
    ["to a deleted organization", "update organizations set deleted_at = now() where id = $1"],
  ])("refuses an invitation %s", async (_why, sql) => {
    const code = await codeFrom(admin);
    runSqlLocally(
      `begin; ${sql.replace("$1", `'${organizationId}'`).replace("$2", `'${admin.id}'`)}; commit;`,
    );
    expect((await read(guest, code)).error?.code).toBe(CLOSED);
    expect((await answer(guest, code)).error?.code).toBe(CLOSED);
    expect(await roleOf(guest)).toBeNull();
  });

  it("refuses the owner role from an owner who is now an admin", async () => {
    const code = await codeFrom(owner, "owner");
    await setMembership(service, organizationId, admin.id, "owner");
    await setMembership(service, organizationId, owner.id, "admin");
    expect((await answer(guest, code)).error?.code).toBe(CLOSED);
  });

  it("refuses to join an organization without an active owner", async () => {
    const code = await codeFrom(admin);
    await setMembership(service, organizationId, owner.id, "member");
    expect((await answer(guest, code)).error?.code).toBe(CLOSED);
  });

  it("lets nobody give more than they have", async () => {
    expect((await invite(member)).error?.code).toBe(DENIED);
    expect((await invite(guest)).error?.code).toBe(DENIED);
    expect((await invite(admin, "owner")).error?.code).toBe(DENIED);
    expect((await pending(member)).error?.code).toBe(DENIED);
    expect((await pending(owner)).data).toEqual([]);
  });

  it("keeps the invitation of an owner out of the hands of an admin", async () => {
    const { data } = await invite(owner, "owner");
    expect((await invite(admin, "member")).error?.code).toBe(DENIED);
    expect((await revoke(admin, data.id)).error?.code).toBe(DENIED);
    expect((await answer(guest, data.code)).data).toBe(
      await publicIdOf(service, "organizations", organizationId),
    );
    expect(await roleOf(guest)).toBe("owner");
  });

  it("lets an admin invite an address whose invitation as owner expired", async () => {
    await codeFrom(owner, "owner");
    const expired = await service
      .from("organization_invitations")
      .update({ expires_at: new Date().toISOString() })
      .eq("organization_id", organizationId);
    expect(expired.error).toBeNull();
    await answer(guest, await codeFrom(admin, "member"));
    expect(await roleOf(guest)).toBe("member");
  });

  it("keeps the role of a current member who accepts an older invitation", async () => {
    const code = await codeFrom(owner, "admin");
    await setMembership(service, organizationId, guest.id, "member");
    expect((await answer(guest, code)).data).toBe(
      await publicIdOf(service, "organizations", organizationId),
    );
    expect(await roleOf(guest)).toBe("member");
    expect((await auditActions())?.map(({ action }) => action)).toEqual([
      "organization.invitation_created",
    ]);
  });

  it("answers the same for an address with an account and one without", async () => {
    const nobody = `nobody-${randomUUID()}@example.test`;
    const own = {
      id: expect.any(String),
      code: expect.any(String),
      expires_at: expect.any(String),
    };
    const known = await invite(owner);
    const unknown = await invite(owner, "member", nobody);
    expect(known.data).toEqual({ ...own, email: guest.email, organization_name: "Acme" });
    expect(unknown.data).toEqual({ ...own, email: nobody, organization_name: "Acme" });
    expect((await invite(owner, "member", member.email)).error?.code).toBe("INV03");
  });

  it("replaces the link and the role when it is sent again", async () => {
    const first = await codeFrom(owner, "member");
    const second = await codeFrom(admin, "admin");
    const { data: sends } = await service
      .from("organization_invitations")
      .select("org_role, revoked_at")
      .eq("organization_id", organizationId)
      .order("created_at");
    expect(sends).toEqual([
      { org_role: "member", revoked_at: expect.any(String) },
      { org_role: "admin", revoked_at: null },
    ]);
    expect((await answer(guest, first)).error?.code).toBe(CLOSED);
    expect((await pending(owner)).data).toMatchObject([{ email: guest.email, org_role: "admin" }]);
    expect((await answer(guest, second)).data).toBe(
      await publicIdOf(service, "organizations", organizationId),
    );
  });

  it("stops working when it is revoked, and cannot be revoked from another organization", async () => {
    const { data } = await invite(admin);
    const outsider = await createPerson("outsider");
    const ownId = await ownOrganizationId(outsider.client);
    const foreign = await outsider.client.rpc("revoke_organization_invitation", {
      p_org_id: ownId,
      p_invitation_id: data.id,
    });
    expect(foreign.error?.code).toBe("P0002");
    expect((await revoke(member, data.id)).error?.code).toBe(DENIED);
    expect((await revoke(admin, data.id)).error).toBeNull();
    expect((await revoke(admin, data.id)).error?.code).toBe("P0002");
    expect((await answer(guest, data.code)).error?.code).toBe(CLOSED);
  });

  it.each([
    ["not an address", "member"],
    ["", "member"],
    ["ok@example.test", "root"],
    ["Prize<ok@example.test>", "member"],
    ["ok@example.test,other@example.test", "member"],
  ])("rejects %j as %s", async (email, orgRole) => {
    expect((await invite(owner, orgRole, email)).error?.code).toBe("22023");
  });

  it("sends at most twenty an hour for the whole organization, resends included", async () => {
    pretendSent({ emails: strangers(20), ago: "61 minutes" });
    pretendSent({ emails: strangers(19) });
    await codeFrom(owner);
    expect((await invite(owner)).error?.code).toBe("INV04");
    expect((await invite(admin, "member", "other@example.test")).error?.code).toBe("INV04");
  });

  it("sends at most ten a day to one address, whichever organization asks", async () => {
    const elsewhere = await anotherOrganization();
    pretendSent({ emails: guestTimes(10), from: elsewhere, ago: "25 hours" });
    pretendSent({ emails: guestTimes(9), from: elsewhere });
    await codeFrom(owner);
    expect((await invite(owner)).error?.code).toBe("INV05");
    expect((await invite(owner, "member", strangers(1)[0])).error).toBeNull();
  });

  it("lets one organization use only three of those ten, resends included", async () => {
    pretendSent({ emails: guestTimes(3), ago: "25 hours" });
    for (const _ of [1, 2, 3]) await codeFrom(owner);
    expect((await invite(owner)).error?.code).toBe("INV05");
  });

  it("counts again after waiting for another organization that invites the same address", async () => {
    const elsewhere = await anotherOrganization();
    pretendSent({ emails: guestTimes(9), from: elsewhere });
    const tenth = commitOnceSomeoneWaits(`
      select pg_advisory_xact_lock(hashtextextended('invitation:${guest.email}', 0));
      insert into public.organization_invitations (organization_id, email, org_role, code_hash, expires_at)
      values ('${elsewhere}', '${guest.email}', 'member', sha256('${randomUUID()}'), now())
    `);
    const [eleventh] = await Promise.all([
      vi.waitUntil(isHoldingItsLocks, { timeout: 5_000 }).then(() => invite(owner)),
      tenth,
    ]);
    expect(eleventh.error?.code).toBe("INV05");
  });

  it("does not bring back a person who was removed or left after it was sent", async () => {
    const code = await codeFrom(owner);
    await setMembership(service, organizationId, guest.id, "member");
    await owner.client.rpc("remove_organization_member", {
      p_org_id: organizationId,
      p_user_id: guest.id,
    });
    expect((await pending(owner)).data).toEqual([]);
    expect((await answer(guest, code)).error?.code).toBe(CLOSED);
    expect(await roleOf(guest)).toBeNull();

    expect((await answer(guest, await codeFrom(owner))).data).toBe(
      await publicIdOf(service, "organizations", organizationId),
    );
  });

  it("does not bring them back when the removal began before the invitation", async () => {
    await setMembership(service, organizationId, guest.id, "member");
    runSqlLocally(`
      begin;
      insert into public.organization_invitations
        (organization_id, email, org_role, invited_by, code_hash, expires_at, created_at)
      values ('${organizationId}', '${guest.email}', 'member', '${owner.id}', sha256('${randomUUID()}'), now() + interval '1 day', now() + interval '1 second');
      update public.organization_members set deleted_at = now() where user_id = '${guest.id}';
      commit;
    `);
    expect((await pending(owner)).data).toEqual([]);
  });

  it("does not bring them back through an address they had before", async () => {
    const code = await codeFrom(owner);
    const changeAddress = (email: string) =>
      service.auth.admin.updateUserById(guest.id, { email, email_confirm: true });
    await changeAddress(`later-${guest.email}`);
    await setMembership(service, organizationId, guest.id, "member");
    await owner.client.rpc("remove_organization_member", {
      p_org_id: organizationId,
      p_user_id: guest.id,
    });
    await changeAddress(guest.email);
    expect((await answer(guest, code)).error?.code).toBe(CLOSED);
    expect(await roleOf(guest)).toBeNull();
  });

  it("works for an invitation that waited for the removal to finish", async () => {
    await setMembership(service, organizationId, guest.id, "member");
    const removal = commitOnceSomeoneWaits(
      `select 1 from public.organizations where id = '${organizationId}' for no key update`,
      `update public.organization_members set deleted_at = clock_timestamp() where user_id = '${guest.id}'`,
    );
    const [code] = await Promise.all([
      vi.waitUntil(isHoldingItsLocks, { timeout: 5_000 }).then(() => codeFrom(owner)),
      removal,
    ]);
    expect((await answer(guest, code)).data).toBe(
      await publicIdOf(service, "organizations", organizationId),
    );
  });

  it("tells a former member that an invitation is for another person", async () => {
    const code = await codeFrom(owner);
    await owner.client.rpc("remove_organization_member", {
      p_org_id: organizationId,
      p_user_id: member.id,
    });
    expect((await read(member, code)).error?.code).toBe(FOR_ANOTHER);
  });

  it("tells the ones that still work from the ones that need sending again", async () => {
    await codeFrom(admin);
    const usable = async () =>
      (await pending(owner)).data.map(({ is_usable }: { is_usable: boolean }) => is_usable);
    expect(await usable()).toEqual([true]);
    await setMembership(service, organizationId, admin.id, "member");
    expect(await usable()).toEqual([false]);
    await codeFrom(owner);
    expect(await usable()).toEqual([true]);
  });

  it("needs a yes or a no", async () => {
    const code = await codeFrom(owner);
    const unclear = await guest.client.rpc("answer_my_invitation", {
      p_code: code,
      p_accept: null,
    });
    expect(unclear.error?.code).toBe("22023");
    expect((await answer(guest, code)).data).toBe(
      await publicIdOf(service, "organizations", organizationId),
    );
  });

  it("refuses a person who is deactivated while they accept", async () => {
    const code = await codeFrom(owner, "owner");
    const deactivation = commitOnceSomeoneWaits(`
      set local app.bypass_columns = 'is_active,deactivated_at';
      update public.profiles set is_active = false, deactivated_at = now() where id = '${guest.id}'
    `);
    const [accepted] = await Promise.all([
      vi.waitUntil(isHoldingItsLocks, { timeout: 5_000 }).then(() => answer(guest, code)),
      deactivation,
    ]);
    expect(accepted.error?.code).toBe("28000");
    expect(await roleOf(guest)).toBeNull();
  });

  it("waits for a deactivation that holds the organization, without a deadlock", async () => {
    const code = await codeFrom(owner);
    const deactivation = commitOnceSomeoneWaits(
      `select 1 from public.organizations where id = '${organizationId}' for no key update`,
      `set local app.bypass_columns = 'is_active,deactivated_at';
       set local lock_timeout = '3s';
       update public.profiles set is_active = false, deactivated_at = now() where id = '${guest.id}'`,
    );
    const [accepted] = await Promise.all([
      vi.waitUntil(isHoldingItsLocks, { timeout: 5_000 }).then(() => answer(guest, code)),
      deactivation,
    ]);
    expect(accepted.error?.code).toBe("28000");
  });

  it("joins once when the same person accepts twice at the same time", async () => {
    const code = await codeFrom(owner);
    const answers = await Promise.all([answer(guest, code), answer(guest, code)]);
    expect(answers.filter(({ error }) => error === null)).toHaveLength(1);
    expect(answers.find(({ error }) => error)?.error?.code).toBe(CLOSED);
    expect(await roleOf(guest)).toBe("member");
  });

  it("checks the inviter again after waiting for a change in the organization", async () => {
    const code = await codeFrom(admin);
    const removal = commitOnceSomeoneWaits(`
      select 1 from public.organizations where id = '${organizationId}' for no key update;
      update public.organization_members set deleted_at = now() where user_id = '${admin.id}'
    `);
    const [accepted] = await Promise.all([
      vi.waitUntil(isHoldingItsLocks, { timeout: 5_000 }).then(() => answer(guest, code)),
      removal,
    ]);
    expect(accepted.error?.code).toBe(CLOSED);
    expect(await roleOf(guest)).toBeNull();
  });

  it("forgets an invitation 90 days after it was answered, withdrawn or expired", async () => {
    const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
    const kept = [
      { email: "recent-expiry@x.test", expires_at: daysAgo(89) },
      { email: "recent-answer@x.test", expires_at: daysAgo(95), accepted_at: daysAgo(89) },
      { email: "recent-withdrawal@x.test", expires_at: daysAgo(95), revoked_at: daysAgo(89) },
    ];
    const forgotten = [
      { email: "old-expiry@x.test", expires_at: daysAgo(91) },
      { email: "old-answer@x.test", expires_at: daysAgo(91), accepted_at: daysAgo(91) },
      { email: "old-withdrawal@x.test", expires_at: daysAgo(80), revoked_at: daysAgo(91) },
    ];
    for (const invitation of [...kept, ...forgotten]) {
      const { error } = await service.from("organization_invitations").insert({
        ...invitation,
        organization_id: organizationId,
        org_role: "member",
        code_hash: `\\x${randomUUID().replaceAll("-", "")}`,
      });
      expect(error).toBeNull();
    }

    expect((await service.rpc("purge_organization_invitations")).error).toBeNull();

    const { data } = await service
      .from("organization_invitations")
      .select("email")
      .eq("organization_id", organizationId)
      .order("email");
    expect(data?.map(({ email }) => email)).toEqual(kept.map(({ email }) => email).sort());
  });
});
