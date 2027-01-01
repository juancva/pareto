import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import {
  orgRoleOf,
  organizationIdsOf,
  ownOrganizationId,
  publicIdOf,
  setMembership,
} from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { changeMemberRole, renameOrganization } from "@/tests/utils/versioned-edits";
import { commitOnceSomeoneWaits, isHoldingItsLocks } from "@/tests/utils/run-sql";
import { createSignedInPerson, setProfile, type TestPerson } from "@/tests/utils/test-person";
import { serviceClient } from "@/tests/utils/suite-clients";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const DENIED = "42501";
const NEEDS_OWNER = "ORG01";

describe.skipIf(!RUN)("one person in several organizations (integration)", () => {
  const service = serviceClient();
  const users: TestPerson[] = [];
  let ana: TestPerson;
  let ben: TestPerson;
  let anaOrg: string;
  let benOrg: string;

  async function createUser(label: string): Promise<TestPerson> {
    const user = await createSignedInPerson(service, `membership-${label}`);
    users.push(user);
    return user;
  }

  const remove = (caller: TestPerson, organizationId: string, target: TestPerson) =>
    caller.client.rpc("remove_organization_member", {
      p_org_id: organizationId,
      p_user_id: target.id,
    });

  const changeRole = (
    caller: TestPerson,
    organizationId: string,
    target: TestPerson,
    orgRole: string,
  ) =>
    changeMemberRole(service, caller.client, {
      organizationId,
      userId: target.id,
      newRole: orgRole,
    });

  const pause = (user: TestPerson) =>
    setProfile(service, user.id, { is_active: false, deactivated_at: new Date().toISOString() });

  const visibleOrganizations = async ({ client }: TestPerson) =>
    (await organizationIdsOf(client)).sort();

  async function visibleMembers({ client }: TestPerson, organizationId: string) {
    const { data, error } = await client.rpc("get_organization_members", {
      p_org_id: organizationId,
    });
    if (error?.code === DENIED) return [];
    if (error) throw new Error(`members read failed: ${error.message}`);
    return data.data.map(({ id }: { id: string }) => id).sort();
  }

  beforeAll(async () => {
    ana = await createUser("ana");
    ben = await createUser("ben");
    anaOrg = await ownOrganizationId(ana.client);
    benOrg = await ownOrganizationId(ben.client);
  });

  beforeEach(async () => {
    await service
      .from("organization_members")
      .delete()
      .in("organization_id", [anaOrg, benOrg])
      .not("user_id", "in", `(${ana.id},${ben.id})`);
    await service
      .from("organization_members")
      .delete()
      .match({ organization_id: benOrg, user_id: ana.id });
    await setMembership(service, anaOrg, ana.id, "owner");
    await setMembership(service, benOrg, ben.id, "owner");
  });

  afterAll(() =>
    deleteTestColleagues(
      service,
      users.map(({ id }) => id),
    ),
  );

  it("hides an organization and its members from an owner of another", async () => {
    expect(await visibleOrganizations(ana)).toEqual([anaOrg]);
    expect(await visibleMembers(ana, benOrg)).toEqual([]);
    expect((await changeRole(ana, benOrg, ben, "member")).error?.code).toBe(DENIED);
    expect((await remove(ana, benOrg, ben)).error?.code).toBe(DENIED);
    expect((await remove(ana, benOrg, ana)).error?.code).toBe(DENIED);
    const unknown = await remove(ana, randomUUID(), ben);
    expect(unknown.error?.code).toBe(DENIED);
  });

  it("gives a person their own role in each organization, never the other one", async () => {
    await setMembership(service, benOrg, ana.id, "member");

    expect(await visibleOrganizations(ana)).toEqual([anaOrg, benOrg].sort());
    expect(await visibleMembers(ana, benOrg)).toEqual([ana.id, ben.id].sort());
    const rename = (organizationId: string) =>
      renameOrganization(service, ana.client, organizationId, "Renamed");
    expect((await rename(anaOrg)).error).toBeNull();
    expect((await rename(benOrg)).error?.code).toBe(DENIED);
    expect((await changeRole(ana, benOrg, ben, "member")).error?.code).toBe(DENIED);
    expect((await remove(ana, benOrg, ben)).error?.code).toBe(DENIED);
  });

  it("closes access at once for a removed person whose session is still valid", async () => {
    await setMembership(service, benOrg, ana.id, "admin");
    expect((await remove(ben, benOrg, ana)).error).toBeNull();

    expect(await visibleOrganizations(ana)).toEqual([anaOrg]);
    expect(await visibleMembers(ana, benOrg)).toEqual([]);
    const members = await ana.client.rpc("get_organization_members", { p_org_id: benOrg });
    expect(members.error?.code).toBe(DENIED);
    const renamed = await renameOrganization(service, ana.client, benOrg, "Taken");
    expect(renamed.error?.code).toBe(DENIED);
  });

  it("never reads or changes the closed membership of a person who comes back", async () => {
    const admin = await createUser("admin");
    await setMembership(service, benOrg, admin.id, "admin");
    await setMembership(service, benOrg, ana.id, "member");
    expect((await remove(ben, benOrg, ana)).error).toBeNull();
    expect(await visibleMembers(ben, benOrg)).toEqual([admin.id, ben.id].sort());

    await setMembership(service, benOrg, ana.id, "owner");
    const twice = await service
      .from("organization_members")
      .insert({ organization_id: benOrg, user_id: ana.id, org_role: "owner" });
    expect(twice.error?.code).toBe("23505");
    expect((await changeRole(admin, benOrg, ana, "member")).error?.code).toBe(DENIED);
    expect((await changeRole(ben, benOrg, ana, "admin")).error).toBeNull();
    expect((await remove(ana, benOrg, ana)).error).toBeNull();

    const { data } = await service
      .from("organization_members")
      .select("org_role, deleted_by")
      .match({ organization_id: benOrg, user_id: ana.id })
      .order("created_at");
    expect(data).toEqual([
      { org_role: "member", deleted_by: ben.id },
      { org_role: "admin", deleted_by: ana.id },
    ]);
  });

  it("records who removed a person, and who left", async () => {
    await setMembership(service, benOrg, ana.id, "member");
    expect((await remove(ben, benOrg, ana)).error).toBeNull();
    await setMembership(service, benOrg, ana.id, "member");
    expect((await remove(ana, benOrg, ana)).error).toBeNull();

    const { data } = await service
      .from("audit_logs")
      .select("actor_id, action, organization_public_id, before_data")
      .eq("entity_id", await publicIdOf(service, "profiles", ana.id))
      .in("action", ["organization.member_removed", "organization.member_left"])
      .order("created_at", { ascending: false })
      .limit(2);
    const membership = {
      organization_public_id: await publicIdOf(service, "organizations", benOrg),
      before_data: { org_role: "member" },
    };
    expect(data).toEqual([
      { actor_id: ana.id, action: "organization.member_left", ...membership },
      { actor_id: ben.id, action: "organization.member_removed", ...membership },
    ]);
  });

  it("lets who manages it end the membership of a deactivated person before they return", async () => {
    const [paused, member] = [await createUser("paused"), await createUser("member")];
    await setMembership(service, benOrg, paused.id, "admin");
    await setMembership(service, benOrg, member.id, "member");
    await pause(paused);

    const seenBy = async (viewer: TestPerson) => {
      const { data } = await viewer.client.rpc("get_organization_members", { p_org_id: benOrg });
      return data.data.find(({ id }: { id: string }) => id === paused.id);
    };
    expect(await seenBy(member)).toBeUndefined();
    expect(await seenBy(ben)).toMatchObject({ org_role: "admin", is_active: false });
    const invited = await ben.client.rpc("invite_to_organization", {
      p_org_id: benOrg,
      p_email: paused.email,
      p_org_role: "member",
    });
    expect(invited.error?.code).toBe("INV03");

    expect((await remove(ben, benOrg, paused)).error).toBeNull();
    await setProfile(service, paused.id, { is_active: true, deactivated_at: null });
    expect(await visibleOrganizations(paused)).toEqual([]);
  });

  it("refuses every way for the last active owner to go, even alone", async () => {
    expect((await remove(ben, benOrg, ben)).error?.code).toBe(NEEDS_OWNER);
    expect((await changeRole(ben, benOrg, ben, "member")).error?.code).toBe(NEEDS_OWNER);

    const paused = await createUser("paused");
    await setMembership(service, benOrg, paused.id, "owner");
    await pause(paused);
    expect((await remove(ben, benOrg, ben)).error?.code).toBe(NEEDS_OWNER);
    expect(await orgRoleOf(service, benOrg, ben.id)).toBe("owner");
  });

  it("lets an owner step down while another stays, and nobody else change their own role", async () => {
    await setMembership(service, benOrg, ana.id, "admin");
    expect((await changeRole(ana, benOrg, ana, "member")).error?.code).toBe(DENIED);
    expect((await changeRole(ana, benOrg, ana, "owner")).error?.code).toBe(DENIED);

    await setMembership(service, benOrg, ana.id, "owner");
    expect((await changeRole(ana, benOrg, ana, "member")).error).toBeNull();
    expect(await orgRoleOf(service, benOrg, ana.id)).toBe("member");
  });

  it("keeps the last owner whose exit waited for another owner to leave", async () => {
    await setMembership(service, benOrg, ana.id, "owner");
    const otherExit = commitOnceSomeoneWaits(`
      select 1 from public.organizations where id = '${benOrg}' for no key update;
      update public.organization_members set deleted_at = now()
      where organization_id = '${benOrg}' and user_id = '${ana.id}' and deleted_at is null
    `);
    const [exit] = await Promise.all([
      vi.waitUntil(isHoldingItsLocks, { timeout: 5_000 }).then(() => remove(ben, benOrg, ben)),
      otherExit,
    ]);
    expect(exit.error?.code).toBe(NEEDS_OWNER);
    expect(await orgRoleOf(service, benOrg, ben.id)).toBe("owner");
  });

  it("deactivates a member of two organizations while both change, without a deadlock", async () => {
    const admin = await createUser("app-admin");
    await setProfile(service, admin.id, { app_role: "admin" });
    const shared = await createUser("shared");
    const [first, last] = [anaOrg, benOrg].sort();
    for (const organizationId of [anaOrg, benOrg]) {
      await setMembership(service, organizationId, shared.id, "member");
    }
    const changes = commitOnceSomeoneWaits(
      `select 1 from public.organizations where id = '${first}' for no key update`,
      `set local lock_timeout = '3s';
       select 1 from public.organizations where id = '${last}' for no key update;
       select 1 from public.profiles where id = '${shared.id}' for key share`,
    );
    const [deactivation] = await Promise.all([
      vi
        .waitUntil(isHoldingItsLocks, { timeout: 5_000 })
        .then(() => admin.client.rpc("deactivate_user", { p_user_id: shared.id })),
      changes,
    ]);
    expect(deactivation.error).toBeNull();
  });

  it("refuses to deactivate or delete the only owner of any of their organizations", async () => {
    const { data: shared, error } = await service
      .from("organizations")
      .insert({ name: "Shared" })
      .select("id")
      .single();
    if (error) throw new Error(`organization fixture failed: ${error.message}`);
    await setMembership(service, shared.id, ben.id, "owner");
    await setMembership(service, shared.id, ana.id, "member");

    try {
      for (const organizationId of [shared.id, benOrg]) {
        const refused = await service
          .from("profiles")
          .update({ is_active: false, deactivated_at: new Date().toISOString() })
          .eq("id", ben.id);
        expect(refused.error?.code).toBe(NEEDS_OWNER);
        expect((await service.from("profiles").delete().eq("id", ben.id)).error?.code).toBe(
          NEEDS_OWNER,
        );
        await setMembership(service, benOrg, ana.id, "member");
        if (organizationId === shared.id) {
          await setMembership(service, shared.id, ana.id, "owner");
        }
      }
      expect(await orgRoleOf(service, benOrg, ben.id)).toBe("owner");
    } finally {
      await service.from("organizations").delete().eq("id", shared.id);
    }
  });

  it("does not let a member back in while no owner is active", async () => {
    const admin = await createUser("reactivating-admin");
    await setProfile(service, admin.id, { app_role: "admin" });
    const member = await createUser("returning");
    await setMembership(service, benOrg, member.id, "member");
    await pause(member);
    await pause(ben);
    const reactivate = (user: TestPerson) =>
      admin.client.rpc("reactivate_user", { p_user_id: user.id });

    expect((await reactivate(member)).error?.code).toBe(NEEDS_OWNER);
    expect((await reactivate(ben)).error).toBeNull();
    expect((await reactivate(member)).error).toBeNull();
  });

  it.each([
    {
      attempt: "a rename",
      role: "admin",
      act: () => renameOrganization(service, ana.client, benOrg, "Too late"),
    },
    { attempt: "the exit of a member", role: "member", act: () => remove(ana, benOrg, ana) },
  ] as const)(
    "refuses $attempt that waited while its author was removed",
    async ({ role, act }) => {
      await setMembership(service, benOrg, ana.id, role);
      const removal = commitOnceSomeoneWaits(`
      select 1 from public.organizations where id = '${benOrg}' for no key update;
      update public.organization_members set deleted_at = now()
      where organization_id = '${benOrg}' and user_id = '${ana.id}' and deleted_at is null
    `);
      const [late] = await Promise.all([
        vi.waitUntil(isHoldingItsLocks, { timeout: 5_000 }).then(act),
        removal,
      ]);
      expect(late.error?.code).toBe(DENIED);
    },
  );

  it.each(["reactivate_user", "deactivate_user"])(
    "%s refuses an admin who lost access while it waited",
    async (action) => {
      const admin = await createUser("losing-access");
      await setProfile(service, admin.id, { app_role: "admin" });
      await pause(ben);

      const deactivation = commitOnceSomeoneWaits(`
        select 1 from public.organizations where id = '${benOrg}' for no key update;
        set local app.bypass_columns = 'is_active,deactivated_at';
        update public.profiles set is_active = false, deactivated_at = now() where id = '${admin.id}'
      `);
      const [change] = await Promise.all([
        vi
          .waitUntil(isHoldingItsLocks, { timeout: 5_000 })
          .then(() => admin.client.rpc(action, { p_user_id: ben.id })),
        deactivation,
      ]);
      expect(change.error?.code).toBe(DENIED);
    },
  );

  it("keeps the last active owner of two organizations whose other owners need each other", async () => {
    const carla = await createUser("last-active-owner");
    for (const organizationId of [anaOrg, benOrg]) {
      await setMembership(service, organizationId, carla.id, "owner");
    }
    await setMembership(service, anaOrg, ben.id, "member");
    await setMembership(service, benOrg, ana.id, "member");
    for (const owner of [ana, ben]) await pause(owner);

    expect((await service.from("profiles").delete().eq("id", carla.id)).error?.code).toBe(
      NEEDS_OWNER,
    );
  });
});
