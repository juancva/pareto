// @vitest-environment node

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import { orgRoleOf, ownOrganizationId, setMembership } from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { commitOnceSomeoneWaits, isHoldingItsLocks, runSqlLocally } from "@/tests/utils/run-sql";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const SUPABASE_URL = suiteAddress("SUPABASE_URL");
const PASSWORD = "Ab12345678.";
const DENIED = "42501";
const NEEDS_OWNER = "ORG01";

const newClient = (key: string | undefined) =>
  createClient(SUPABASE_URL, key || "unset", {
    auth: { persistSession: false, autoRefreshToken: false },
  });

interface TestUser {
  id: string;
  client: SupabaseClient;
}

describe.skipIf(!RUN)("one person in several organizations (integration)", () => {
  const service = newClient(process.env.SUPABASE_SERVICE_ROLE_KEY);
  const users: TestUser[] = [];
  let ana: TestUser;
  let ben: TestUser;
  let anaOrg: string;
  let benOrg: string;

  async function createUser(label: string): Promise<TestUser> {
    const client = newClient(process.env.SUPABASE_PUBLISHABLE_KEY);
    const { data, error } = await client.auth.signUp({
      email: `membership-${label}-${randomUUID()}@example.com`,
      password: PASSWORD,
    });
    if (error || !data.user) throw new Error(`signUp failed: ${error?.message}`);
    const user = { id: data.user.id, client };
    users.push(user);
    return user;
  }

  const remove = (caller: TestUser, organizationId: string, target: TestUser) =>
    caller.client.rpc("remove_organization_member", {
      p_org_id: organizationId,
      p_user_id: target.id,
    });

  const changeRole = (
    caller: TestUser,
    organizationId: string,
    target: TestUser,
    orgRole: string,
  ) =>
    caller.client.rpc("update_member_role", {
      p_org_id: organizationId,
      p_user_id: target.id,
      p_new_role: orgRole,
    });

  const pause = (user: TestUser) =>
    service
      .from("profiles")
      .update({ is_active: false, deactivated_at: new Date().toISOString() })
      .eq("id", user.id);

  async function visibleOrganizations(user: TestUser) {
    const { data, error } = await user.client.from("organizations").select("id");
    if (error) throw new Error(`organizations read failed: ${error.message}`);
    return data.map(({ id }) => id).sort();
  }

  async function visibleMembers(user: TestUser, organizationId: string) {
    const { data, error } = await user.client
      .from("organization_members")
      .select("user_id")
      .eq("organization_id", organizationId);
    if (error) throw new Error(`memberships read failed: ${error.message}`);
    return data.map(({ user_id }) => user_id).sort();
  }

  beforeAll(async () => {
    ana = await createUser("ana");
    ben = await createUser("ben");
    anaOrg = await ownOrganizationId(service, ana.id);
    benOrg = await ownOrganizationId(service, ben.id);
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

  it("signs a person up as the owner of an organization of their own", async () => {
    expect(await visibleOrganizations(ana)).toEqual([anaOrg]);
    expect(await orgRoleOf(service, anaOrg, ana.id)).toBe("owner");
  });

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
      ana.client.rpc("update_organization_name", { p_org_id: organizationId, p_name: "Renamed" });
    expect((await rename(anaOrg)).error).toBeNull();
    expect((await rename(benOrg)).error?.code).toBe(DENIED);
    expect((await changeRole(ana, benOrg, ben, "member")).error?.code).toBe(DENIED);
    expect((await remove(ana, benOrg, ben)).error?.code).toBe(DENIED);
    const members = await ana.client.rpc("get_organization_members", { p_org_id: benOrg });
    expect(members.error?.code).toBe(DENIED);
  });

  it("ignores the old organization columns of a profile", async () => {
    const { error } = await service
      .from("profiles")
      .update({ organization_id: benOrg, org_role: "owner" })
      .eq("id", ana.id);
    expect(error).toBeNull();

    expect(await visibleOrganizations(ana)).toEqual([anaOrg]);
    expect((await ana.client.rpc("is_org_admin", { p_org_id: benOrg })).data).toBe(false);
  });

  it("closes access at once for a removed person whose session is still valid", async () => {
    await setMembership(service, benOrg, ana.id, "admin");
    expect((await remove(ben, benOrg, ana)).error).toBeNull();

    expect(await visibleOrganizations(ana)).toEqual([anaOrg]);
    expect(await visibleMembers(ana, benOrg)).toEqual([]);
    const members = await ana.client.rpc("get_organization_members", { p_org_id: benOrg });
    expect(members.error?.code).toBe(DENIED);
    const renamed = await ana.client.rpc("update_organization_name", {
      p_org_id: benOrg,
      p_name: "Taken",
    });
    expect(renamed.error?.code).toBe(DENIED);
  });

  it("keeps the closed membership as history when a person comes back", async () => {
    await setMembership(service, benOrg, ana.id, "admin");
    expect((await remove(ben, benOrg, ana)).error).toBeNull();
    await setMembership(service, benOrg, ana.id, "member");

    const { data } = await service
      .from("organization_members")
      .select("org_role, deleted_by")
      .match({ organization_id: benOrg, user_id: ana.id })
      .order("created_at");
    expect(data).toEqual([
      { org_role: "admin", deleted_by: ben.id },
      { org_role: "member", deleted_by: null },
    ]);
    const twice = await service
      .from("organization_members")
      .insert({ organization_id: benOrg, user_id: ana.id, org_role: "owner" });
    expect(twice.error?.code).toBe("23505");
  });

  it("records who removed a person, and who left", async () => {
    await setMembership(service, benOrg, ana.id, "member");
    expect((await remove(ben, benOrg, ana)).error).toBeNull();
    await setMembership(service, benOrg, ana.id, "member");
    expect((await remove(ana, benOrg, ana)).error).toBeNull();

    const { data } = await service
      .from("audit_logs")
      .select("user_id, action, before_data")
      .eq("entity_id", ana.id)
      .in("action", ["organization.member_removed", "organization.member_left"])
      .order("created_at", { ascending: false })
      .limit(2);
    const before_data = { org_role: "member", org_id: benOrg };
    expect(data).toEqual([
      { user_id: ana.id, action: "organization.member_left", before_data },
      { user_id: ben.id, action: "organization.member_removed", before_data },
    ]);
  });

  it("lets an org admin remove a member but never an owner, and a member nobody", async () => {
    const third = await createUser("third");
    await setMembership(service, benOrg, ana.id, "member");
    await setMembership(service, benOrg, third.id, "member");
    expect((await remove(ana, benOrg, third)).error?.code).toBe(DENIED);

    await setMembership(service, benOrg, ana.id, "admin");
    await setMembership(service, benOrg, third.id, "owner");
    expect((await remove(ana, benOrg, third)).error?.code).toBe(DENIED);

    await setMembership(service, benOrg, third.id, "member");
    expect((await remove(ana, benOrg, third)).error).toBeNull();
  });

  it("refuses every way for the last active owner to go, even alone", async () => {
    expect((await remove(ben, benOrg, ben)).error?.code).toBe(NEEDS_OWNER);
    expect((await changeRole(ben, benOrg, ben, "member")).error?.code).toBe(NEEDS_OWNER);

    const paused = await createUser("paused");
    await setMembership(service, benOrg, paused.id, "owner");
    expect((await pause(paused)).error).toBeNull();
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

  it("lets only one of two owners leave at the same time", async () => {
    for (let round = 0; round < 10; round += 1) {
      await setMembership(service, benOrg, ana.id, "owner");
      await setMembership(service, benOrg, ben.id, "owner");
      const results = await Promise.all([remove(ana, benOrg, ana), remove(ben, benOrg, ben)]);
      expect(results.map(({ error }) => error?.code ?? "left").sort()).toEqual([
        NEEDS_OWNER,
        "left",
      ]);
    }
  });

  it("refuses to deactivate or delete the only owner of any of their organizations", async () => {
    const { data: shared, error } = await service
      .from("organizations")
      .insert({ name: "Shared", slug: `shared-${randomUUID()}` })
      .select("id")
      .single();
    if (error) throw new Error(`organization fixture failed: ${error.message}`);
    await setMembership(service, shared.id, ben.id, "owner");
    await setMembership(service, shared.id, ana.id, "member");

    try {
      for (const organizationId of [shared.id, benOrg]) {
        expect((await pause(ben)).error?.code).toBe(NEEDS_OWNER);
        expect((await service.auth.admin.deleteUser(ben.id)).error).not.toBeNull();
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
    await service.from("profiles").update({ app_role: "admin" }).eq("id", admin.id);
    const member = await createUser("returning");
    await setMembership(service, benOrg, member.id, "member");
    expect((await pause(member)).error).toBeNull();
    expect((await pause(ben)).error).toBeNull();
    const reactivate = (user: TestUser) =>
      admin.client.rpc("reactivate_user", { p_user_id: user.id });

    expect((await reactivate(member)).error?.code).toBe(NEEDS_OWNER);
    expect((await reactivate(ben)).error).toBeNull();
    expect((await reactivate(member)).error).toBeNull();
  });

  it("refuses a rename that waited while its author was removed", async () => {
    await setMembership(service, benOrg, ana.id, "admin");
    const removal = commitOnceSomeoneWaits(`
      select 1 from public.organizations where id = '${benOrg}' for no key update;
      update public.organization_members set deleted_at = now()
      where organization_id = '${benOrg}' and user_id = '${ana.id}' and deleted_at is null
    `);
    const [rename] = await Promise.all([
      vi
        .waitUntil(isHoldingItsLocks, { timeout: 5_000 })
        .then(() =>
          ana.client.rpc("update_organization_name", { p_org_id: benOrg, p_name: "Too late" }),
        ),
      removal,
    ]);
    expect(rename.error?.code).toBe(DENIED);
  });

  it.each(["reactivate_user", "deactivate_user"])(
    "%s refuses an admin who lost access while it waited",
    async (action) => {
      const admin = await createUser("losing-access");
      await service.from("profiles").update({ app_role: "admin" }).eq("id", admin.id);
      expect((await pause(ben)).error).toBeNull();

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

  it("does not let anyone reactivate themselves", async () => {
    const admin = await createUser("own-return");
    await service.from("profiles").update({ app_role: "admin" }).eq("id", admin.id);
    const own = await admin.client.rpc("reactivate_user", { p_user_id: admin.id });
    expect(own.error?.code).toBe(DENIED);
  });

  it("keeps the last active owner of two organizations whose other owners need each other", async () => {
    const carla = await createUser("last-active-owner");
    for (const organizationId of [anaOrg, benOrg]) {
      await setMembership(service, organizationId, carla.id, "owner");
    }
    await setMembership(service, anaOrg, ben.id, "member");
    await setMembership(service, benOrg, ana.id, "member");
    for (const owner of [ana, ben]) expect((await pause(owner)).error).toBeNull();

    expect((await service.auth.admin.deleteUser(carla.id)).error).not.toBeNull();
  });

  it("deactivates two people who share two organizations at once without a deadlock", async () => {
    const admin = await createUser("app-admin");
    await service.from("profiles").update({ app_role: "admin" }).eq("id", admin.id);
    await setMembership(service, anaOrg, ben.id, "owner");
    await setMembership(service, benOrg, ana.id, "owner");
    await setMembership(service, anaOrg, admin.id, "owner");
    await setMembership(service, benOrg, admin.id, "owner");

    for (let round = 0; round < 10; round += 1) {
      const results = await Promise.all(
        [ana, ben].map(({ id }) => admin.client.rpc("deactivate_user", { p_user_id: id })),
      );
      expect(results.map(({ error }) => error?.code ?? "ok")).toEqual(["ok", "ok"]);
      await service
        .from("profiles")
        .update({ is_active: true, deactivated_at: null })
        .in("id", [ana.id, ben.id]);
    }
  });
});

it.skipIf(!RUN)("every policy of a table with an organization asks for a membership", () => {
  const unguarded = runSqlLocally(`
    select coalesce(json_agg(p.tablename || '.' || p.policyname), '[]')
    from pg_policies p
    where p.schemaname = 'public'
      and (p.tablename = 'organizations' or exists (
        select 1 from information_schema.columns c
        where c.table_schema = 'public' and c.table_name = p.tablename
          and c.column_name = 'organization_id'
      ))
      and p.tablename <> 'profiles'
      and concat(p.qual, ' ', p.with_check) !~ '(my_memberships|is_org_admin)\\('
  `);
  expect(JSON.parse(unguarded)).toEqual([]);
});
