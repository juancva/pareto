import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import { createOrganization, publicIdOf, setMembership } from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { renameOrganization } from "@/tests/utils/versioned-edits";
import { createSignedInPerson, setProfile, type TestPerson } from "@/tests/utils/test-person";
import { serviceClient } from "@/tests/utils/suite-clients";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const PUBLIC_ID = /^org_[1-9A-HJ-NP-Za-km-z]{16}$/;
const CHOSEN = "org_2222222222222222";

describe.skipIf(!RUN)("who can use the public ID of an organization (integration)", () => {
  const service = serviceClient();
  const people = {} as Record<"member" | "outsider" | "former" | "deactivated", TestPerson>;
  let organizationId: string;
  let publicId: string;

  beforeAll(async () => {
    organizationId = await createOrganization(service, "Named");
    for (const name of ["member", "outsider", "former", "deactivated"] as const) {
      people[name] = await createSignedInPerson(service, `public-id-${name}`);
      if (name !== "outsider") {
        await setMembership(service, organizationId, people[name].id, "member");
      }
    }
    await service
      .from("organization_members")
      .update({ deleted_at: new Date().toISOString() })
      .eq("user_id", people.former.id);
    await setProfile(service, people.deactivated.id, {
      is_active: false,
      deactivated_at: new Date().toISOString(),
    });
    publicId = await publicIdOf(service, "organizations", organizationId);
  });

  afterAll(async () => {
    await deleteTestColleagues(
      service,
      Object.values(people).map(({ id }) => id),
    );
    await service.from("organizations").delete().eq("id", organizationId);
  });

  const find = async (client: SupabaseClient, p_public_id: string) => {
    const { data, error } = await client.rpc("find_my_organization", { p_public_id });
    expect(error).toBeNull();
    return data;
  };

  it("answers a member with the organization of the ID, and lists it with the same ID", async () => {
    expect(publicId).toMatch(PUBLIC_ID);
    const { client } = people.member;
    expect(await find(client, publicId)).toEqual({ id: organizationId });
    expect((await client.rpc("get_my_organizations")).data).toEqual([
      expect.objectContaining({ id: organizationId, public_id: publicId }),
    ]);
  });

  it("answers nothing for an ID that is not exact, nor for the UUID", async () => {
    const otherCase = publicId.replace(/[a-z](?=[^a-z]*$)|[A-Z](?=[^A-Z]*$)/g, (letter) =>
      letter === letter.toLowerCase() ? letter.toUpperCase() : letter.toLowerCase(),
    );
    expect(otherCase).not.toBe(publicId);
    const wrong = [
      otherCase,
      publicId.replace("org_", "user_"),
      `${publicId} `,
      "%",
      "",
      organizationId,
      `org_${organizationId}`,
    ];
    for (const id of wrong) expect(await find(people.member.client, id)).toBeNull();
  });

  it.each(["outsider", "former", "deactivated"] as const)(
    "tells %s who knows the ID the same as about one that does not exist, and changes nothing",
    async (name) => {
      const { client } = people[name];
      expect(await find(client, publicId)).toBeNull();
      expect(await find(client, "org_1111111111111111")).toBeNull();
      const renamed = await renameOrganization(service, client, organizationId, "Taken over");
      expect(renamed.error?.code).toBe("42501");
    },
  );

  it("lets no client choose an ID, and nobody change or erase one, not even the server", async () => {
    const { client } = people.member;
    const chosen = { name: "Chosen", public_id: CHOSEN };
    expect((await client.from("organizations").insert(chosen)).error?.code).toBe("42501");
    for (const writer of [client, service]) {
      for (const public_id of [CHOSEN, null]) {
        const changed = await writer
          .from("organizations")
          .update({ public_id })
          .eq("id", organizationId);
        expect(changed.error?.code).toBe("42501");
      }
    }
    const renamed = await service
      .from("organizations")
      .update({ name: "Named" })
      .eq("id", organizationId);
    expect(renamed.error).toBeNull();
  });

  it("refuses an ID that another organization has, or that is not well formed", async () => {
    for (const [public_id, code] of [
      [publicId, "23505"],
      ["org_0000000000000000", "23514"],
      [null, "23502"],
    ]) {
      const { error } = await service.from("organizations").insert({ name: "Copy", public_id });
      expect(error?.code).toBe(code);
    }
  });
});
