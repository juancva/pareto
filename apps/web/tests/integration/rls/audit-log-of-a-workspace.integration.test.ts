import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import { createWorkspace, publicIdOf, setMembership } from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { serviceClient } from "@/tests/utils/suite-clients";
import { createSignedInPerson, setProfile, type TestPerson } from "@/tests/utils/test-person";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

describe.skipIf(!RUN)("the Audit Log of one Workspace, found by ID (integration)", () => {
  const service = serviceClient();
  let admin: TestPerson;
  let owner: TestPerson;
  let member: TestPerson;
  let north: { id: string; publicId: string };
  let south: { id: string; publicId: string };

  async function createSharedWorkspace(name: string) {
    const id = await createWorkspace(service, name);
    await setMembership(service, id, owner.id, "owner");
    await setMembership(service, id, member.id, "member");
    return { id, publicId: await publicIdOf(service, "workspaces", id) };
  }

  async function call(caller: TestPerson, name: string, args: object) {
    const { data, error } = await caller.client.rpc(name, args);
    if (error) throw new Error(`${name} failed: ${error.message}`);
    return data;
  }

  const actionsOf = async (publicId: string) =>
    (await call(admin, "get_admin_audit_logs", { p_search: publicId })).data.map(
      ({ action, workspace_public_id }: Record<string, string>) => {
        expect(workspace_public_id).toBe(publicId);
        return action;
      },
    );

  beforeAll(async () => {
    [admin, owner, member] = await Promise.all([
      createSignedInPerson(service, "audited-reader"),
      createSignedInPerson(service, "audited-owner"),
      createSignedInPerson(service, "audited-member"),
    ]);
    await setProfile(service, admin.id, { app_role: "admin" });
    north = await createSharedWorkspace("North");
    south = await createSharedWorkspace("South");
  });

  afterAll(async () => {
    await deleteTestColleagues(service, [admin.id, owner.id, member.id]);
    await service.from("workspaces").delete().eq("id", north.id);
  });

  it("holds everything that happened in it and nothing of another, also once it is deleted", async () => {
    await call(owner, "invite_to_workspace", {
      p_workspace_id: north.id,
      p_email: `audited-${randomUUID()}@example.test`,
      p_workspace_role: "member",
    });
    await call(owner, "update_member_role", {
      p_workspace_id: south.id,
      p_user_id: member.id,
      p_new_role: "admin",
      p_expected_role: "member",
    });
    const refused = await member.client.rpc("update_member_role", {
      p_workspace_id: north.id,
      p_user_id: owner.id,
      p_new_role: "member",
      p_expected_role: "owner",
    });
    expect(refused.error?.code).toBe("42501");
    await call(member, "remove_workspace_member", {
      p_workspace_id: north.id,
      p_user_id: member.id,
    });
    await call(owner, "remove_workspace_member", {
      p_workspace_id: south.id,
      p_user_id: member.id,
    });

    const inNorth = ["workspace.member_left", "access.refused", "workspace.invitation_created"];
    const inSouth = ["workspace.member_removed", "workspace.member_role_changed"];
    expect(await actionsOf(north.publicId)).toEqual(inNorth);
    expect(await actionsOf(south.publicId)).toEqual(inSouth);

    expect((await service.from("workspaces").delete().eq("id", south.id)).error).toBeNull();
    expect(await actionsOf(south.publicId)).toEqual(inSouth);
    expect(await actionsOf(north.publicId)).toEqual(inNorth);
  });
});
