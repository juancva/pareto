import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import { orgRoleOf, ownOrganizationId, publicIdOf, setMembership } from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "@/tests/utils/suite-address";
import { createSignedInPerson, type TestPerson } from "@/tests/utils/test-person";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const CONFLICT = "40001";
const INVALID = "22023";

describe.skipIf(!RUN)("a save based on an old version (integration)", () => {
  const service = createClient(
    suiteAddress("SUPABASE_URL"),
    process.env.SUPABASE_SERVICE_ROLE_KEY || "unset",
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  let ada: TestPerson;
  let grace: TestPerson;
  let member: TestPerson;
  let organizationId: string;

  beforeAll(async () => {
    ada = await createSignedInPerson(service, "stale-ada");
    grace = await createSignedInPerson(service, "stale-grace");
    member = await createSignedInPerson(service, "stale-member");
    organizationId = await ownOrganizationId(ada.client);
    await setMembership(service, organizationId, grace.id, "owner");
    await setMembership(service, organizationId, member.id, "member");
  });

  afterAll(() =>
    deleteTestColleagues(
      service,
      [ada, grace, member].map((person) => person?.id),
    ),
  );

  describe("the name of an organization", () => {
    const open = async ({ client }: TestPerson) => {
      const { data } = await client.rpc("get_my_organizations");
      return data.find(({ id }: { id: string }) => id === organizationId);
    };
    const rename = ({ client }: TestPerson, name: string, seen: string | null) =>
      client.rpc("update_organization_name", {
        p_org_id: organizationId,
        p_name: name,
        p_expected_updated_at: seen,
      });
    const renames = async () => {
      const { data } = await service
        .from("audit_logs")
        .select("user_id, entity_type, before_data, after_data")
        .match({
          action: "organization.renamed",
          entity_id: await publicIdOf(service, "organizations", organizationId),
        });
      return data;
    };

    it("refuses the second person, keeps the first name, and audits only the change", async () => {
      const seen = await open(ada);
      const saved = await rename(ada, "Analytical Engines", seen.updated_at);
      expect(saved.error).toBeNull();

      expect((await rename(grace, "Compilers", seen.updated_at)).error?.code).toBe(CONFLICT);
      expect((await rename(grace, "Compilers", null)).error?.code).toBe(CONFLICT);
      expect(await open(grace)).toMatchObject({
        name: "Analytical Engines",
        updated_at: saved.data.updated_at,
      });

      const repeated = await rename(grace, "Analytical Engines", saved.data.updated_at);
      expect(repeated.error).toBeNull();
      expect(await renames()).toEqual([
        {
          user_id: ada.id,
          entity_type: "organization",
          before_data: { name: seen.name },
          after_data: { name: "Analytical Engines" },
        },
      ]);
    });

    it("lets only one of two people who save at once win", async () => {
      const { updated_at: seen } = await open(ada);
      const saves = await Promise.all([
        rename(ada, "From Ada", seen),
        rename(grace, "From Grace", seen),
      ]);
      expect(saves.map(({ error }) => error?.code)).toEqual(
        expect.arrayContaining([undefined, CONFLICT]),
      );
    });
  });

  it("refuses to change the role of a member that someone else changed meanwhile", async () => {
    const change = ({ client }: TestPerson, newRole: string, seenRole: string | null) =>
      client.rpc("update_member_role", {
        p_org_id: organizationId,
        p_user_id: member.id,
        p_new_role: newRole,
        p_expected_role: seenRole,
      });
    expect((await change(ada, "admin", "member")).error).toBeNull();

    expect((await change(grace, "owner", "member")).error?.code).toBe(CONFLICT);
    expect((await change(grace, "owner", null)).error?.code).toBe(CONFLICT);
    expect(await orgRoleOf(service, organizationId, member.id)).toBe("admin");
    expect((await change(grace, "member", "admin")).error).toBeNull();
  });

  describe("the own profile", () => {
    const open = async () => (await ada.client.rpc("get_my_profile")).data;
    const save = (seen: string | null, fields: Record<string, unknown>) =>
      ada.client.rpc("update_my_profile", { p_expected_updated_at: seen, ...fields });

    it("refuses the second tab and keeps what the first one saved", async () => {
      const { updated_at: seen } = await open();
      const first = await save(seen, { p_first_name: "Ada", p_last_name: "Lovelace" });
      expect(first.error).toBeNull();
      expect(first.data).toEqual(await open());

      expect((await save(seen, { p_last_name: "Byron" })).error?.code).toBe(CONFLICT);
      expect((await save(null, { p_last_name: "Byron" })).error?.code).toBe(CONFLICT);
      expect(await open()).toMatchObject({ first_name: "Ada", last_name: "Lovelace" });
      expect((await save(first.data.updated_at, { p_last_name: "King" })).error).toBeNull();
    });
  });

  describe("the name and photo of a profile", () => {
    const refused = [
      { p_first_name: "" },
      { p_first_name: "   " },
      { p_last_name: " A " },
      { p_last_name: "a".repeat(101) },
      { p_avatar_url: "https://photos.example.com/face.webp" },
      { p_avatar_url: "//photos.example.com/face.webp" },
      { p_avatar_url: "../files/face.webp" },
      { p_avatar_url: "" },
      { p_avatar_url: "00000000-0000-0000-0000-000000000010/photo-of-another-person.webp" },
    ];

    async function saveBothWays(fields: Record<string, unknown>) {
      const versionOfAda = async () =>
        (await service.from("profiles").select("updated_at").eq("id", ada.id).single()).data
          ?.updated_at;
      const own = await ada.client.rpc("update_my_profile", {
        p_expected_updated_at: await versionOfAda(),
        ...fields,
      });
      const byAdmin = await grace.client.rpc("admin_update_user_profile", {
        p_user_id: ada.id,
        p_expected_updated_at: await versionOfAda(),
        ...fields,
      });
      return [own, byAdmin];
    }

    beforeAll(async () => {
      const { error } = await service
        .from("profiles")
        .update({ app_role: "admin" })
        .eq("id", grace.id);
      expect(error).toBeNull();
    });

    it.each(refused)("refuses %j from the person and from an admin", async (fields) => {
      const saves = await saveBothWays(fields);
      expect(saves.map(({ error }) => error?.code)).toEqual([INVALID, INVALID]);
    });

    it("trims a name and accepts a photo of our storage, from both", async () => {
      const photo = `${ada.id}/face.webp`;
      const saves = await saveBothWays({ p_first_name: " Ada ", p_avatar_url: photo });
      for (const { data, error } of saves) {
        expect(error).toBeNull();
        expect(data).toMatchObject({ first_name: "Ada", avatar_url: photo });
      }
    });
  });
});
