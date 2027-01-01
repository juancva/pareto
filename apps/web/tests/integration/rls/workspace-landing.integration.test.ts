import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import {
  createWorkspace,
  workspaceRoleOf,
  ownWorkspaceId,
  publicIdOf,
  setMembership,
} from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { commitOnceSomeoneWaits, isHoldingItsLocks } from "@/tests/utils/run-sql";
import { createSignedInPerson, setProfile } from "@/tests/utils/test-person";
import { serviceClient } from "@/tests/utils/suite-clients";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

describe.skipIf(!RUN)("the workspace a person lands on (integration)", () => {
  const service = serviceClient();
  const workspaceIds: string[] = [];
  const userIds: string[] = [];
  let client: SupabaseClient;
  let userId: string;

  beforeEach(async () => {
    const person = await createSignedInPerson(service, "landing");
    await setProfile(service, person.id, { first_name: "Ada" });
    client = person.client;
    userId = person.id;
    userIds.push(userId);
  });

  afterAll(async () => {
    await service.from("workspaces").delete().in("created_by", userIds).throwOnError();
    await service.from("workspaces").delete().in("id", workspaceIds).throwOnError();
    await deleteTestColleagues(service, userIds);
  });

  async function createShared() {
    const id = await createWorkspace(service, "Shared");
    workspaceIds.push(id);
    return id;
  }
  const publicId = (id: string) => publicIdOf(service, "workspaces", id);

  async function land(lastVisited?: string) {
    const { data, error } = await client.rpc("open_my_workspace", {
      p_last_visited: lastVisited,
    });
    expect(error).toBeNull();
    return data as string | null;
  }

  async function membershipCount() {
    const { count } = await service
      .from("workspace_members")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId);
    return count;
  }

  it("creates an own workspace on the first visit, not at sign-up", async () => {
    expect(await membershipCount()).toBe(0);
    const own = await ownWorkspaceId(client);
    expect(await workspaceRoleOf(service, own, userId)).toBe("owner");
    const { data } = await service.from("workspaces").select("name").eq("id", own).single();
    expect(data?.name).toBe("Ada's workspace");
    expect(await land()).toBe(await publicId(own));
    const { data: audited } = await service
      .from("audit_logs")
      .select("action, entity_id")
      .eq("actor_id", userId)
      .eq("entity_type", "workspace");
    expect(audited).toEqual([{ action: "workspace.created", entity_id: await publicId(own) }]);
  });

  it("creates nothing for a person without a name, whom the app asks for it first", async () => {
    await setProfile(service, userId, { first_name: null });
    const { error } = await client.rpc("open_my_workspace");
    expect(error?.code).toBe("23502");
    expect(await membershipCount()).toBe(0);
  });

  describe("the name of the first workspace", () => {
    const nameOf = async (id: string) =>
      (await service.from("workspaces").select("name").eq("id", id).single()).data?.name;
    const callThemselves = (first_name: string) => setProfile(service, userId, { first_name });

    it("follows the first name of its owner until someone writes another", async () => {
      const own = await ownWorkspaceId(client);
      await callThemselves("Augusta");
      expect(await nameOf(own)).toBe("Augusta's workspace");

      await service.from("workspaces").update({ name: "Engines" }).eq("id", own).throwOnError();
      await callThemselves("Ada");
      expect(await nameOf(own)).toBe("Engines");
    });

    it("stays when who created it no longer owns it, or when it is of someone else", async () => {
      const own = await ownWorkspaceId(client);
      const shared = await createWorkspace(service, "Ada's workspace");
      workspaceIds.push(shared);
      await setMembership(service, shared, userId, "owner");
      await service
        .from("workspace_members")
        .insert({ workspace_id: own, user_id: userIds[0], workspace_role: "owner" })
        .throwOnError();
      await setMembership(service, own, userId, "member");
      await callThemselves("Augusta");
      expect([await nameOf(own), await nameOf(shared)]).toEqual([
        "Ada's workspace",
        "Ada's workspace",
      ]);
    });
  });

  it("creates only one when two first visits happen at once", async () => {
    const id = randomUUID();
    workspaceIds.push(id);
    const otherVisit = commitOnceSomeoneWaits(`
      select 1 from public.profiles where id = '${userId}' for no key update;
      insert into public.workspaces (id, name) values ('${id}', 'First');
      insert into public.workspace_members (workspace_id, user_id, workspace_role)
      values ('${id}', '${userId}', 'owner')
    `);
    const [landing] = await Promise.all([
      vi.waitUntil(isHoldingItsLocks, { timeout: 5_000 }).then(() => land()),
      otherVisit,
    ]);
    expect(landing).toBe(await publicId(id));
    expect(await membershipCount()).toBe(1);
  });

  it("waits for an invitation that is being accepted, and creates nothing", async () => {
    const shared = await createShared();
    const accepting = commitOnceSomeoneWaits(`
      insert into public.workspace_members (workspace_id, user_id, workspace_role)
      values ('${shared}', '${userId}', 'member')
    `);
    const [landing] = await Promise.all([
      vi.waitUntil(isHoldingItsLocks, { timeout: 5_000 }).then(() => land()),
      accepting,
    ]);
    expect(landing).toBe(await publicId(shared));
    expect(await membershipCount()).toBe(1);
  });

  it("creates nothing for a person deactivated while they enter", async () => {
    const deactivation = commitOnceSomeoneWaits(`
      set local app.bypass_columns = 'is_active,deactivated_at';
      update public.profiles set is_active = false, deactivated_at = now() where id = '${userId}'
    `);
    const [landing] = await Promise.all([
      vi
        .waitUntil(isHoldingItsLocks, { timeout: 5_000 })
        .then(() => client.rpc("open_my_workspace")),
      deactivation,
    ]);
    expect(landing.error?.code).toBe("28000");
    expect(await membershipCount()).toBe(0);
  });

  it("opens the last one visited while the person still belongs to it", async () => {
    const own = await land();
    const shared = await createShared();
    await setMembership(service, shared, userId, "member");
    const sharedPublicId = await publicId(shared);
    expect(await land(sharedPublicId)).toBe(sharedPublicId);

    await service
      .from("workspaces")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", shared);
    expect(await land(sharedPublicId)).toBe(own);
    expect(await land(await publicId(await createShared()))).toBe(own);
    expect(await land(shared)).toBe(own);
  });

  it("creates nothing for a person who joined another workspace first", async () => {
    const shared = await createShared();
    await setMembership(service, shared, userId, "member");
    expect(await land()).toBe(await publicId(shared));
    expect(await membershipCount()).toBe(1);
  });

  it("answers nothing, and creates nothing, for a person who left them all", async () => {
    await setMembership(service, await createShared(), userId, "member");
    await service
      .from("workspace_members")
      .update({ deleted_at: new Date().toISOString() })
      .eq("user_id", userId);
    expect(await land()).toBeNull();
    expect(await membershipCount()).toBe(1);
  });
});
