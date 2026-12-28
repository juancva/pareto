// @vitest-environment node

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import {
  createOrganization,
  ownOrganizationId,
  publicIdOf,
  setMembership,
} from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { renameOrganization } from "@/tests/utils/versioned-edits";
import { runSqlLocally } from "@/tests/utils/run-sql";
import { createSignedInPerson, type TestPerson } from "@/tests/utils/test-person";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const PUBLIC_ID = /^org_[1-9A-HJ-NP-Za-km-z]{16}$/;
const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

const newClient = (key: string | undefined) =>
  createClient(suiteAddress("SUPABASE_URL"), key || "unset", {
    auth: { persistSession: false, autoRefreshToken: false },
  });

const CHOSEN = "org_2222222222222222";

describe.skipIf(!RUN)("the public IDs that the database gives (integration)", () => {
  it("uses every character of the alphabet equally often", () => {
    const counts = JSON.parse(
      runSqlLocally(`
        select json_object_agg(letter, times) from (
          select letter, count(*) as times
          from generate_series(1, 5000) n, public.new_public_id(case when n > 0 then 'org' end) id,
               regexp_split_to_table(substr(id, 5), '') letter
          group by letter
        ) counted`),
    ) as Record<string, number>;
    expect(Object.keys(counts).sort().join("")).toBe([...ALPHABET].sort().join(""));
    const expected = (5000 * 16) / ALPHABET.length;
    for (const times of Object.values(counts)) {
      expect(Math.abs(times - expected)).toBeLessThan(6 * Math.sqrt(expected));
    }
  });

  it("finds one by its index", () => {
    const plan = runSqlLocally(`
      set enable_seqscan = off;
      explain select id from public.organizations where public_id = '${CHOSEN}'`);
    expect(plan).toContain("Index Scan using organizations_public_id_key");
  });
});

describe.skipIf(!RUN)("who can use the public ID of an organization (integration)", () => {
  const service = newClient(process.env.SUPABASE_SERVICE_ROLE_KEY);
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
    await service
      .from("profiles")
      .update({ is_active: false, deactivated_at: new Date().toISOString() })
      .eq("id", people.deactivated.id);
    publicId = await publicIdOf(service, "organizations", organizationId);
  });

  afterAll(async () => {
    await deleteTestColleagues(
      service,
      Object.values(people).map(({ id }) => id),
    );
    await service.from("organizations").delete().eq("id", organizationId);
  });

  const find = async (client: SupabaseClient, p_public_id: string) =>
    (await client.rpc("find_my_organization", { p_public_id })).data;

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
      const direct = await client.from("organizations").select("id").eq("public_id", publicId);
      expect(direct.data).toEqual([]);
      const renamed = await renameOrganization(service, client, organizationId, "Taken over");
      expect(renamed.error?.code).toBe("42501");
    },
  );

  it("refuses a visitor", async () => {
    const visitor = newClient(process.env.SUPABASE_PUBLISHABLE_KEY);
    const { error } = await visitor.rpc("find_my_organization", { p_public_id: publicId });
    expect(error?.code).toBe("42501");
  });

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

  it("creates one organization with one ID when two first visits happen at once", async () => {
    const { client, id } = people.outsider;
    const [first, second] = await Promise.all([
      ownOrganizationId(client),
      ownOrganizationId(client),
    ]);
    expect(second).toBe(first);
    const { data } = await service.from("organizations").select("public_id").eq("created_by", id);
    expect(data).toEqual([{ public_id: expect.stringMatching(PUBLIC_ID) }]);
  });
});
