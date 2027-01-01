import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import {
  workspaceRoleOf,
  workspaceIdsOf,
  ownWorkspaceId,
  publicIdOf,
  setMembership,
} from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { changeMemberRole, renameWorkspace } from "@/tests/utils/versioned-edits";
import { commitOnceSomeoneWaits, isHoldingItsLocks } from "@/tests/utils/run-sql";
import { createSignedInPerson, setProfile, type TestPerson } from "@/tests/utils/test-person";
import { serviceClient } from "@/tests/utils/suite-clients";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const DENIED = "42501";
const NEEDS_OWNER = "WSP01";

describe.skipIf(!RUN)("one person in several workspaces (integration)", () => {
  const service = serviceClient();
  const users: TestPerson[] = [];
  let ana: TestPerson;
  let ben: TestPerson;
  let anaWorkspace: string;
  let benWorkspace: string;

  async function createUser(label: string): Promise<TestPerson> {
    const user = await createSignedInPerson(service, `membership-${label}`);
    users.push(user);
    return user;
  }

  const remove = (caller: TestPerson, workspaceId: string, target: TestPerson) =>
    caller.client.rpc("remove_workspace_member", {
      p_workspace_id: workspaceId,
      p_user_id: target.id,
    });

  const changeRole = (
    caller: TestPerson,
    workspaceId: string,
    target: TestPerson,
    workspaceRole: string,
  ) =>
    changeMemberRole(service, caller.client, {
      workspaceId,
      userId: target.id,
      newRole: workspaceRole,
    });

  const pause = (user: TestPerson) =>
    setProfile(service, user.id, { is_active: false, deactivated_at: new Date().toISOString() });

  const visibleWorkspaces = async ({ client }: TestPerson) => (await workspaceIdsOf(client)).sort();

  async function visibleMembers({ client }: TestPerson, workspaceId: string) {
    const { data, error } = await client.rpc("get_workspace_members", {
      p_workspace_id: workspaceId,
    });
    if (error?.code === DENIED) return [];
    if (error) throw new Error(`members read failed: ${error.message}`);
    return data.data.map(({ id }: { id: string }) => id).sort();
  }

  beforeAll(async () => {
    ana = await createUser("ana");
    ben = await createUser("ben");
    anaWorkspace = await ownWorkspaceId(ana.client);
    benWorkspace = await ownWorkspaceId(ben.client);
  });

  beforeEach(async () => {
    await service
      .from("workspace_members")
      .delete()
      .in("workspace_id", [anaWorkspace, benWorkspace])
      .not("user_id", "in", `(${ana.id},${ben.id})`);
    await service
      .from("workspace_members")
      .delete()
      .match({ workspace_id: benWorkspace, user_id: ana.id });
    await setMembership(service, anaWorkspace, ana.id, "owner");
    await setMembership(service, benWorkspace, ben.id, "owner");
  });

  afterAll(() =>
    deleteTestColleagues(
      service,
      users.map(({ id }) => id),
    ),
  );

  it("hides a workspace and its members from an owner of another", async () => {
    expect(await visibleWorkspaces(ana)).toEqual([anaWorkspace]);
    expect(await visibleMembers(ana, benWorkspace)).toEqual([]);
    expect((await changeRole(ana, benWorkspace, ben, "member")).error?.code).toBe(DENIED);
    expect((await remove(ana, benWorkspace, ben)).error?.code).toBe(DENIED);
    expect((await remove(ana, benWorkspace, ana)).error?.code).toBe(DENIED);
    const unknown = await remove(ana, randomUUID(), ben);
    expect(unknown.error?.code).toBe(DENIED);
  });

  it("gives a person their own role in each workspace, never the other one", async () => {
    await setMembership(service, benWorkspace, ana.id, "member");

    expect(await visibleWorkspaces(ana)).toEqual([anaWorkspace, benWorkspace].sort());
    expect(await visibleMembers(ana, benWorkspace)).toEqual([ana.id, ben.id].sort());
    const rename = (workspaceId: string) =>
      renameWorkspace(service, ana.client, workspaceId, "Renamed");
    expect((await rename(anaWorkspace)).error).toBeNull();
    expect((await rename(benWorkspace)).error?.code).toBe(DENIED);
    expect((await changeRole(ana, benWorkspace, ben, "member")).error?.code).toBe(DENIED);
    expect((await remove(ana, benWorkspace, ben)).error?.code).toBe(DENIED);
  });

  it("gives the emails of a workspace only to who manages it", async () => {
    await setMembership(service, benWorkspace, ana.id, "member");
    const emailsFor = async ({ client }: TestPerson, p_search?: string) => {
      const { data, error } = await client.rpc("get_workspace_members", {
        p_workspace_id: benWorkspace,
        p_search,
      });
      expect(error).toBeNull();
      return Object.fromEntries(
        data.data.map(({ id, email }: { id: string; email: string | null }) => [id, email]),
      );
    };

    expect(await emailsFor(ana)).toEqual({ [ana.id]: ana.email, [ben.id]: null });
    expect(await emailsFor(ana, ben.email)).toEqual({});
    expect(await emailsFor(ana, ana.email)).toEqual({ [ana.id]: ana.email });

    await setMembership(service, benWorkspace, ana.id, "admin");
    expect(await emailsFor(ana)).toEqual({ [ana.id]: ana.email, [ben.id]: ben.email });
    expect(await emailsFor(ana, ben.email)).toEqual({ [ben.id]: ben.email });
  });

  it("closes access at once for a removed person whose session is still valid", async () => {
    await setMembership(service, benWorkspace, ana.id, "admin");
    expect((await remove(ben, benWorkspace, ana)).error).toBeNull();

    expect(await visibleWorkspaces(ana)).toEqual([anaWorkspace]);
    expect(await visibleMembers(ana, benWorkspace)).toEqual([]);
    const members = await ana.client.rpc("get_workspace_members", { p_workspace_id: benWorkspace });
    expect(members.error?.code).toBe(DENIED);
    const renamed = await renameWorkspace(service, ana.client, benWorkspace, "Taken");
    expect(renamed.error?.code).toBe(DENIED);
  });

  it("never reads or changes the closed membership of a person who comes back", async () => {
    const admin = await createUser("admin");
    await setMembership(service, benWorkspace, admin.id, "admin");
    await setMembership(service, benWorkspace, ana.id, "member");
    expect((await remove(ben, benWorkspace, ana)).error).toBeNull();
    expect(await visibleMembers(ben, benWorkspace)).toEqual([admin.id, ben.id].sort());

    await setMembership(service, benWorkspace, ana.id, "owner");
    const twice = await service
      .from("workspace_members")
      .insert({ workspace_id: benWorkspace, user_id: ana.id, workspace_role: "owner" });
    expect(twice.error?.code).toBe("23505");
    expect((await changeRole(admin, benWorkspace, ana, "member")).error?.code).toBe(DENIED);
    expect((await changeRole(ben, benWorkspace, ana, "admin")).error).toBeNull();
    expect((await remove(ana, benWorkspace, ana)).error).toBeNull();

    const { data } = await service
      .from("workspace_members")
      .select("workspace_role, deleted_by")
      .match({ workspace_id: benWorkspace, user_id: ana.id })
      .order("created_at");
    expect(data).toEqual([
      { workspace_role: "member", deleted_by: ben.id },
      { workspace_role: "admin", deleted_by: ana.id },
    ]);
  });

  it("records who removed a person, and who left", async () => {
    await setMembership(service, benWorkspace, ana.id, "member");
    expect((await remove(ben, benWorkspace, ana)).error).toBeNull();
    await setMembership(service, benWorkspace, ana.id, "member");
    expect((await remove(ana, benWorkspace, ana)).error).toBeNull();

    const { data } = await service
      .from("audit_logs")
      .select("actor_id, action, workspace_public_id, before_data")
      .eq("entity_id", await publicIdOf(service, "profiles", ana.id))
      .in("action", ["workspace.member_removed", "workspace.member_left"])
      .order("created_at", { ascending: false })
      .limit(2);
    const membership = {
      workspace_public_id: await publicIdOf(service, "workspaces", benWorkspace),
      before_data: { workspace_role: "member" },
    };
    expect(data).toEqual([
      { actor_id: ana.id, action: "workspace.member_left", ...membership },
      { actor_id: ben.id, action: "workspace.member_removed", ...membership },
    ]);
  });

  it("lets who manages it end the membership of a deactivated person before they return", async () => {
    const [paused, member] = [await createUser("paused"), await createUser("member")];
    await setMembership(service, benWorkspace, paused.id, "admin");
    await setMembership(service, benWorkspace, member.id, "member");
    await pause(paused);

    const seenBy = async (viewer: TestPerson) => {
      const { data } = await viewer.client.rpc("get_workspace_members", {
        p_workspace_id: benWorkspace,
      });
      return data.data.find(({ id }: { id: string }) => id === paused.id);
    };
    expect(await seenBy(member)).toBeUndefined();
    expect(await seenBy(ben)).toMatchObject({ workspace_role: "admin", is_active: false });
    const invited = await ben.client.rpc("invite_to_workspace", {
      p_workspace_id: benWorkspace,
      p_email: paused.email,
      p_workspace_role: "member",
    });
    expect(invited.error?.code).toBe("INV03");

    expect((await remove(ben, benWorkspace, paused)).error).toBeNull();
    await setProfile(service, paused.id, { is_active: true, deactivated_at: null });
    expect(await visibleWorkspaces(paused)).toEqual([]);
  });

  it("refuses every way for the last active owner to go, even alone", async () => {
    expect((await remove(ben, benWorkspace, ben)).error?.code).toBe(NEEDS_OWNER);
    expect((await changeRole(ben, benWorkspace, ben, "member")).error?.code).toBe(NEEDS_OWNER);

    const paused = await createUser("paused");
    await setMembership(service, benWorkspace, paused.id, "owner");
    await pause(paused);
    expect((await remove(ben, benWorkspace, ben)).error?.code).toBe(NEEDS_OWNER);
    expect(await workspaceRoleOf(service, benWorkspace, ben.id)).toBe("owner");
  });

  it("lets an owner step down while another stays, and nobody else change their own role", async () => {
    await setMembership(service, benWorkspace, ana.id, "admin");
    expect((await changeRole(ana, benWorkspace, ana, "member")).error?.code).toBe(DENIED);
    expect((await changeRole(ana, benWorkspace, ana, "owner")).error?.code).toBe(DENIED);

    await setMembership(service, benWorkspace, ana.id, "owner");
    expect((await changeRole(ana, benWorkspace, ana, "member")).error).toBeNull();
    expect(await workspaceRoleOf(service, benWorkspace, ana.id)).toBe("member");
  });

  it("keeps the last owner whose exit waited for another owner to leave", async () => {
    await setMembership(service, benWorkspace, ana.id, "owner");
    const otherExit = commitOnceSomeoneWaits(`
      select 1 from public.workspaces where id = '${benWorkspace}' for no key update;
      update public.workspace_members set deleted_at = now()
      where workspace_id = '${benWorkspace}' and user_id = '${ana.id}' and deleted_at is null
    `);
    const [exit] = await Promise.all([
      vi
        .waitUntil(isHoldingItsLocks, { timeout: 5_000 })
        .then(() => remove(ben, benWorkspace, ben)),
      otherExit,
    ]);
    expect(exit.error?.code).toBe(NEEDS_OWNER);
    expect(await workspaceRoleOf(service, benWorkspace, ben.id)).toBe("owner");
  });

  it("deactivates a member of two workspaces while both change, without a deadlock", async () => {
    const admin = await createUser("app-admin");
    await setProfile(service, admin.id, { app_role: "admin" });
    const shared = await createUser("shared");
    const [first, last] = [anaWorkspace, benWorkspace].sort();
    for (const workspaceId of [anaWorkspace, benWorkspace]) {
      await setMembership(service, workspaceId, shared.id, "member");
    }
    const changes = commitOnceSomeoneWaits(
      `select 1 from public.workspaces where id = '${first}' for no key update`,
      `set local lock_timeout = '3s';
       select 1 from public.workspaces where id = '${last}' for no key update;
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

  it("refuses to deactivate or delete the only owner of any of their workspaces", async () => {
    const { data: shared, error } = await service
      .from("workspaces")
      .insert({ name: "Shared" })
      .select("id")
      .single();
    if (error) throw new Error(`workspace fixture failed: ${error.message}`);
    await setMembership(service, shared.id, ben.id, "owner");
    await setMembership(service, shared.id, ana.id, "member");

    try {
      for (const workspaceId of [shared.id, benWorkspace]) {
        const refused = await service
          .from("profiles")
          .update({ is_active: false, deactivated_at: new Date().toISOString() })
          .eq("id", ben.id);
        expect(refused.error?.code).toBe(NEEDS_OWNER);
        expect((await service.from("profiles").delete().eq("id", ben.id)).error?.code).toBe(
          NEEDS_OWNER,
        );
        await setMembership(service, benWorkspace, ana.id, "member");
        if (workspaceId === shared.id) {
          await setMembership(service, shared.id, ana.id, "owner");
        }
      }
      expect(await workspaceRoleOf(service, benWorkspace, ben.id)).toBe("owner");
    } finally {
      await service.from("workspaces").delete().eq("id", shared.id);
    }
  });

  it("does not let a member back in while no owner is active", async () => {
    const admin = await createUser("reactivating-admin");
    await setProfile(service, admin.id, { app_role: "admin" });
    const member = await createUser("returning");
    await setMembership(service, benWorkspace, member.id, "member");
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
      act: () => renameWorkspace(service, ana.client, benWorkspace, "Too late"),
    },
    { attempt: "the exit of a member", role: "member", act: () => remove(ana, benWorkspace, ana) },
  ] as const)(
    "refuses $attempt that waited while its author was removed",
    async ({ role, act }) => {
      await setMembership(service, benWorkspace, ana.id, role);
      const removal = commitOnceSomeoneWaits(`
      select 1 from public.workspaces where id = '${benWorkspace}' for no key update;
      update public.workspace_members set deleted_at = now()
      where workspace_id = '${benWorkspace}' and user_id = '${ana.id}' and deleted_at is null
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
        select 1 from public.workspaces where id = '${benWorkspace}' for no key update;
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

  it("keeps the last active owner of two workspaces whose other owners need each other", async () => {
    const carla = await createUser("last-active-owner");
    for (const workspaceId of [anaWorkspace, benWorkspace]) {
      await setMembership(service, workspaceId, carla.id, "owner");
    }
    await setMembership(service, anaWorkspace, ben.id, "member");
    await setMembership(service, benWorkspace, ana.id, "member");
    for (const owner of [ana, ben]) await pause(owner);

    expect((await service.from("profiles").delete().eq("id", carla.id)).error?.code).toBe(
      NEEDS_OWNER,
    );
  });
});
