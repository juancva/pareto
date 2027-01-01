import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import { publicIdOf } from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { createSignedInPerson, setProfile, type TestPerson } from "@/tests/utils/test-person";
import { serviceClient } from "@/tests/utils/suite-clients";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const PUBLIC_ID = /^user_[1-9A-HJ-NP-Za-km-z]{16}$/;

const CHOSEN = "user_2222222222222222";

describe.skipIf(!RUN)("who finds a person by ID (integration)", () => {
  const service = serviceClient();
  const people = {} as Record<"admin" | "target", TestPerson>;
  let targetPublicId: string;

  beforeAll(async () => {
    for (const name of ["admin", "target"] as const) {
      people[name] = await createSignedInPerson(service, `find-${name}`);
    }
    await setProfile(service, people.admin.id, { app_role: "admin" });
    targetPublicId = await publicIdOf(service, "profiles", people.target.id);
  });

  afterAll(() =>
    deleteTestColleagues(
      service,
      Object.values(people).map(({ id }) => id),
    ),
  );

  const search = async (p_search: string) => {
    const { data, error } = await people.admin.client.rpc("get_admin_users", { p_search });
    expect(error).toBeNull();
    return data;
  };

  it("gives an App Admin that person alone for their ID, with spaces around it too", async () => {
    expect(targetPublicId).toMatch(PUBLIC_ID);
    for (const text of [targetPublicId, ` ${targetPublicId} `]) {
      expect(await search(text)).toMatchObject({
        total: 1,
        data: [{ id: people.target.id, public_id: targetPublicId }],
      });
    }
  });

  it("finds nobody for an ID that is not exact, nor for the UUID", async () => {
    const wrong = [
      targetPublicId.slice(0, -1),
      `${targetPublicId}1`,
      targetPublicId.replace("user_", "workspace_"),
      people.target.id,
    ];
    for (const text of wrong) expect((await search(text)).total).toBe(0);
  });

  it("lets nobody change or erase an ID, not even the server", async () => {
    const { client, id } = people.target;
    for (const writer of [client, people.admin.client, service]) {
      for (const public_id of [CHOSEN, null]) {
        const { error } = await writer.from("profiles").update({ public_id }).eq("id", id);
        expect(error?.code).toBe("42501");
      }
    }
  });

  it("refuses an ID that another person has", async () => {
    const { error } = await service
      .from("profiles")
      .insert({ id: randomUUID(), email: "copy@example.test", public_id: targetPublicId });
    expect(error?.code).toBe("23505");
  });
});
