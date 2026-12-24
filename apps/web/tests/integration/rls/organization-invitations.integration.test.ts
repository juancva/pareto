// @vitest-environment node

import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import { orgRoleOf, setMembership } from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { commitOnceSomeoneWaits, isHoldingItsLocks, runSqlLocally } from "@/tests/utils/run-sql";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const SUPABASE_URL = suiteAddress("SUPABASE_URL");
const DENIED = "42501";
const CLOSED = "INV01";
const FOR_ANOTHER = "INV02";

interface Person {
  id: string;
  email: string;
  client: SupabaseClient;
}

const newClient = (key: string | undefined) =>
  createClient(SUPABASE_URL, key || "unset", {
    auth: { persistSession: false, autoRefreshToken: false },
  });

describe.skipIf(!RUN)("invitations to an organization (integration)", () => {
  const service = newClient(process.env.SUPABASE_SERVICE_ROLE_KEY);
  const people: Person[] = [];
  const organizationIds: string[] = [];
  let organizationId: string;
  let owner: Person;
  let admin: Person;
  let member: Person;
  let guest: Person;

  async function signUp(name: string): Promise<Person> {
    const client = newClient(process.env.SUPABASE_PUBLISHABLE_KEY);
    const email = `${name}-${randomUUID()}@example.com`;
    const { data, error } = await client.auth.signUp({ email, password: "Ab12345678." });
    if (error || !data.user) throw new Error(`signUp failed: ${error?.message}`);
    const person = { id: data.user.id, email, client };
    people.push(person);
    return person;
  }

  beforeEach(async () => {
    organizationId = randomUUID();
    organizationIds.push(organizationId);
    const { error } = await service
      .from("organizations")
      .insert({ id: organizationId, name: "Acme", slug: `invite-${organizationId}` });
    if (error) throw new Error(`organization fixture failed: ${error.message}`);
    [owner, admin, member, guest] = (await Promise.all(
      ["owner", "admin", "member", "guest"].map(signUp),
    )) as [Person, Person, Person, Person];
    await setMembership(service, organizationId, owner.id, "owner");
    await setMembership(service, organizationId, admin.id, "admin");
    await setMembership(service, organizationId, member.id, "member");
  });

  afterAll(async () => {
    await deleteTestColleagues(
      service,
      people.map(({ id }) => id),
    );
    await service.from("organizations").delete().in("id", organizationIds);
  });

  const invite = (caller: Person, orgRole = "member", email = guest.email) =>
    caller.client.rpc("invite_to_organization", {
      p_org_id: organizationId,
      p_email: email,
      p_org_role: orgRole,
    });

  async function codeFrom(caller: Person, orgRole?: string, email?: string): Promise<string> {
    const { data, error } = await invite(caller, orgRole, email);
    if (error) throw new Error(`invite failed: ${error.message}`);
    return data.code;
  }

  const read = (person: Person, code: string) =>
    person.client.rpc("get_my_invitation", { p_code: code });
  const answer = (person: Person, code: string, accept = true) =>
    person.client.rpc("answer_my_invitation", { p_code: code, p_accept: accept });
  const pending = (caller: Person) =>
    caller.client.rpc("get_organization_invitations", { p_org_id: organizationId });
  const revoke = (caller: Person, id: string) =>
    caller.client.rpc("revoke_organization_invitation", {
      p_org_id: organizationId,
      p_invitation_id: id,
    });
  const roleOf = (person: Person) => orgRoleOf(service, organizationId, person.id);

  async function auditActions() {
    const { data } = await service
      .from("audit_logs")
      .select("user_id, action")
      .match({ entity_type: "organization", entity_id: organizationId })
      .order("created_at");
    return data;
  }

  it("lets the invited person see who invites them and to what, and join with that role", async () => {
    await service
      .from("profiles")
      .update({ first_name: "Ada", last_name: null })
      .eq("id", owner.id);
    const code = await codeFrom(owner, "admin", `  ${guest.email.toUpperCase()} `);
    expect((await read(guest, code)).data).toEqual({
      organization_name: "Acme",
      org_role: "admin",
      invited_by: "Ada",
    });
    expect((await answer(guest, code)).data).toBe(organizationId);
    expect(await roleOf(guest)).toBe("admin");
    expect((await pending(owner)).data).toEqual([]);
    expect(await auditActions()).toEqual([
      { user_id: owner.id, action: "organization.invitation_sent" },
      { user_id: guest.id, action: "organization.member_joined" },
    ]);
  });

  it("creates no organization of their own for a person who only accepts", async () => {
    await answer(guest, await codeFrom(owner));
    expect((await guest.client.rpc("open_my_organization")).data).toBe(organizationId);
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
    expect(own.data).not.toBe(organizationId);
  });

  it("works only for the confirmed address it was sent to", async () => {
    const code = await codeFrom(owner);
    expect((await read(member, code)).error?.code).toBe(FOR_ANOTHER);
    expect((await answer(member, code)).error?.code).toBe(FOR_ANOTHER);
    runSqlLocally(`update auth.users set email_confirmed_at = null where id = '${guest.id}'`);
    expect((await answer(guest, code)).error?.code).toBe(FOR_ANOTHER);
    expect(await roleOf(guest)).toBeNull();
  });

  it("stores the code only as a hash", async () => {
    const code = await codeFrom(owner);
    const { data } = await service
      .from("organization_invitations")
      .select("*")
      .eq("organization_id", organizationId);
    expect(data).toHaveLength(1);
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
    expect((await answer(guest, data.code)).data).toBe(organizationId);
    expect(await roleOf(guest)).toBe("owner");
  });

  it("keeps the role of a current member who accepts an older invitation", async () => {
    const code = await codeFrom(owner, "admin");
    await setMembership(service, organizationId, guest.id, "member");
    expect((await answer(guest, code)).data).toBe(organizationId);
    expect(await roleOf(guest)).toBe("member");
    expect((await auditActions())?.map(({ action }) => action)).toEqual([
      "organization.invitation_sent",
    ]);
  });

  it("answers the same for an address with an account and one without", async () => {
    const known = (await invite(owner)).data;
    const unknown = (await invite(owner, "member", `nobody-${randomUUID()}@example.com`)).data;
    expect(Object.keys(known)).toEqual(Object.keys(unknown));
    expect((await invite(owner, "member", member.email)).error?.code).toBe("INV03");
  });

  it("replaces the link and the role when it is sent again", async () => {
    const first = await codeFrom(owner, "member");
    const second = await codeFrom(admin, "admin");
    expect((await answer(guest, first)).error?.code).toBe(CLOSED);
    expect((await pending(owner)).data).toMatchObject([{ email: guest.email, org_role: "admin" }]);
    expect((await answer(guest, second)).data).toBe(organizationId);
  });

  it("stops working when it is revoked, and cannot be revoked from another organization", async () => {
    const { data } = await invite(admin);
    const outsider = await signUp("outsider");
    const ownId = (await outsider.client.rpc("open_my_organization")).data;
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
    ["ok@example.com", "root"],
  ])("rejects %j as %s", async (email, orgRole) => {
    expect((await invite(owner, orgRole, email)).error?.code).toBe("22023");
  });

  it("sends at most twenty an hour for the whole organization, resends included", async () => {
    await codeFrom(owner);
    runSqlLocally(`
      insert into public.audit_logs (action, entity_type, entity_id)
      select 'organization.invitation_sent', 'organization', '${organizationId}'
      from generate_series(1, 19)
    `);
    expect((await invite(owner)).error?.code).toBe("INV04");
    expect((await invite(admin, "member", "other@example.com")).error?.code).toBe("INV04");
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
});
