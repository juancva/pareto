import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import { setMembership } from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { createSignedInPerson, type TestPerson } from "@/tests/utils/test-person";
import { serviceClient } from "@/tests/utils/suite-clients";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

describe.skipIf(!RUN)("the workspaces of a person (integration)", () => {
  const service = serviceClient();
  const people: Record<string, TestPerson> = {};
  const workspaceIds: string[] = [];
  let shared: string;

  const idOf = (name: string) => people[name]?.id ?? "";

  beforeAll(async () => {
    for (const name of ["ana", "ben", "outsider"]) {
      people[name] = await createSignedInPerson(service, name);
    }
  });

  beforeEach(async () => {
    shared = await createWorkspace("Shared");
    await setMembership(service, shared, idOf("ana"), "owner");
    await setMembership(service, shared, idOf("ben"), "member");
  });

  afterAll(async () => {
    await deleteTestColleagues(
      service,
      Object.values(people).map(({ id }) => id),
    );
    await service.from("workspaces").delete().in("id", workspaceIds);
  });

  async function createWorkspace(name: string) {
    const id = randomUUID();
    const { error } = await service.from("workspaces").insert({ id, name: `${name} ${id}` });
    if (error) throw new Error(`workspace fixture failed: ${error.message}`);
    workspaceIds.push(id);
    return id;
  }

  async function listOf(name: string) {
    const { data, error } = await people[name]!.client.rpc("get_my_workspaces");
    expect(error).toBeNull();
    return data as { id: string; name: string; workspace_role: string }[];
  }

  const leave = (name: string) =>
    service
      .from("workspace_members")
      .update({ deleted_at: new Date().toISOString() })
      .match({ workspace_id: shared, user_id: idOf(name) });

  it("lists the current ones by name, each with the role in it", async () => {
    const first = await createWorkspace("A first one");
    await setMembership(service, first, idOf("ben"), "admin");
    const list = await listOf("ben");
    expect(list[0]).toEqual({
      id: first,
      public_id: expect.stringMatching(/^ws_/),
      name: `A first one ${first}`,
      updated_at: expect.any(String),
      workspace_role: "admin",
    });
    expect(list).toContainEqual(
      expect.objectContaining({ id: shared, name: `Shared ${shared}`, workspace_role: "member" }),
    );
    expect(await listOf("outsider")).toEqual([]);
  });

  it("drops the ones left and the ones deleted", async () => {
    const other = await createWorkspace("Other");
    await setMembership(service, other, idOf("ben"), "member");
    await leave("ben");
    await service
      .from("workspaces")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", other);
    const ids = (await listOf("ben")).map(({ id }) => id);
    expect(ids).not.toContain(shared);
    expect(ids).not.toContain(other);
  });
});
