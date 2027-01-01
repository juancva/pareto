import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import { createOrganization, publicIdOf, setMembership } from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { serviceClient } from "@/tests/utils/suite-clients";
import { createSignedInPerson, setProfile, type TestPerson } from "@/tests/utils/test-person";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

describe.skipIf(!RUN)("the audit history of one Organization, found by ID (integration)", () => {
  const service = serviceClient();
  let admin: TestPerson;
  let owner: TestPerson;
  let member: TestPerson;
  let north: { id: string; publicId: string };
  let south: { id: string; publicId: string };

  async function createSharedOrganization(name: string) {
    const id = await createOrganization(service, name);
    await setMembership(service, id, owner.id, "owner");
    await setMembership(service, id, member.id, "member");
    return { id, publicId: await publicIdOf(service, "organizations", id) };
  }

  async function call(caller: TestPerson, name: string, args: object) {
    const { data, error } = await caller.client.rpc(name, args);
    if (error) throw new Error(`${name} failed: ${error.message}`);
    return data;
  }

  const actionsOf = async (publicId: string) =>
    (await call(admin, "get_admin_audit_logs", { p_search: publicId })).data.map(
      ({ action, organization_public_id }: Record<string, string>) => {
        expect(organization_public_id).toBe(publicId);
        return action;
      },
    );

  beforeAll(async () => {
    [admin, owner, member] = await Promise.all([
      createSignedInPerson(service, "history-reader"),
      createSignedInPerson(service, "history-owner"),
      createSignedInPerson(service, "history-member"),
    ]);
    await setProfile(service, admin.id, { app_role: "admin" });
    north = await createSharedOrganization("North");
    south = await createSharedOrganization("South");
  });

  afterAll(async () => {
    await deleteTestColleagues(service, [admin.id, owner.id, member.id]);
    await service.from("organizations").delete().eq("id", north.id);
  });

  it("holds everything that happened in it and nothing of another, also once it is deleted", async () => {
    await call(owner, "invite_to_organization", {
      p_org_id: north.id,
      p_email: `history-${randomUUID()}@example.test`,
      p_org_role: "member",
    });
    await call(owner, "update_member_role", {
      p_org_id: south.id,
      p_user_id: member.id,
      p_new_role: "admin",
      p_expected_role: "member",
    });
    const refused = await member.client.rpc("update_member_role", {
      p_org_id: north.id,
      p_user_id: owner.id,
      p_new_role: "member",
      p_expected_role: "owner",
    });
    expect(refused.error?.code).toBe("42501");
    await call(member, "remove_organization_member", { p_org_id: north.id, p_user_id: member.id });
    await call(owner, "remove_organization_member", { p_org_id: south.id, p_user_id: member.id });

    const inNorth = [
      "organization.member_left",
      "access.refused",
      "organization.invitation_created",
    ];
    const inSouth = ["organization.member_removed", "organization.member_role_changed"];
    expect(await actionsOf(north.publicId)).toEqual(inNorth);
    expect(await actionsOf(south.publicId)).toEqual(inSouth);

    expect((await service.from("organizations").delete().eq("id", south.id)).error).toBeNull();
    expect(await actionsOf(south.publicId)).toEqual(inSouth);
    expect(await actionsOf(north.publicId)).toEqual(inNorth);
  });
});
