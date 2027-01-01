import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import { orgRoleOf, ownOrganizationId, publicIdOf, setMembership } from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { commitOnceSomeoneWaits, isHoldingItsLocks } from "@/tests/utils/run-sql";
import { createSignedInPerson, setProfile, type TestPerson } from "@/tests/utils/test-person";
import { serviceClient } from "@/tests/utils/suite-clients";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const CONFLICT = "40001";
const INVALID = "22023";

describe.skipIf(!RUN)("a save based on an old version (integration)", () => {
  const service = serviceClient();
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

  async function answerAfter<T>(sqlOfTheOther: string, save: () => PromiseLike<T>): Promise<T> {
    const other = commitOnceSomeoneWaits(sqlOfTheOther);
    const answer = vi.waitUntil(isHoldingItsLocks, { timeout: 5_000 }).then(save);
    return (await Promise.all([answer, other]))[0];
  }

  describe("the name of an organization", () => {
    const open = async ({ client }: TestPerson) => {
      const { data } = await client.rpc("get_my_organizations");
      return data.find(({ id }: { id: string }) => id === organizationId);
    };
    const rename = ({ client }: TestPerson, name: string | null, seen: string | null) =>
      client.rpc("update_organization_name", {
        p_org_id: organizationId,
        p_name: name,
        p_expected_updated_at: seen,
      });
    const renames = async () => {
      const { data } = await service
        .from("audit_logs")
        .select("actor_id, entity_type, before_data, after_data")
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
          actor_id: ada.id,
          entity_type: "organization",
          before_data: null,
          after_data: { changed_fields: ["name"] },
        },
      ]);
    });

    it.each(["", "  ", " A ", "a".repeat(101), null])("refuses the name %j", async (name) => {
      const before = await open(ada);
      expect((await rename(ada, name, before.updated_at)).error?.code).toBe(INVALID);
      expect(await open(ada)).toEqual(before);
    });

    it("refuses the person whose save waited for another one", async () => {
      const { updated_at: seen } = await open(ada);
      const late = await answerAfter(
        `update public.organizations set name = 'From Ada' where id = '${organizationId}'`,
        () => rename(grace, "From Grace", seen),
      );
      expect(late.error?.code).toBe(CONFLICT);
      expect(await open(grace)).toMatchObject({ name: "From Ada" });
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

    it("refuses the tab whose save waited for another one", async () => {
      const { updated_at: seen } = await open();
      const late = await answerAfter(
        `update public.profiles set first_name = 'Augusta' where id = '${ada.id}'`,
        () => save(seen, { p_first_name: "Too late" }),
      );
      expect(late.error?.code).toBe(CONFLICT);
      expect(await open()).toMatchObject({ first_name: "Augusta" });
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

    const versionOfAda = async () =>
      (await service.from("profiles").select("updated_at").eq("id", ada.id).single()).data
        ?.updated_at;
    const saveOwn = async (fields: Record<string, unknown>) =>
      ada.client.rpc("update_my_profile", {
        p_expected_updated_at: await versionOfAda(),
        ...fields,
      });
    const saveAsAdmin = async (fields: Record<string, unknown>) =>
      grace.client.rpc("admin_update_user_profile", {
        p_user_id: ada.id,
        p_expected_updated_at: await versionOfAda(),
        ...fields,
      });

    beforeAll(async () => {
      await setProfile(service, grace.id, { app_role: "admin" });
    });

    it.each(refused)("refuses %j from the person and from an admin", async (fields) => {
      expect((await saveOwn(fields)).error?.code).toBe(INVALID);
      expect((await saveAsAdmin(fields)).error?.code).toBe(INVALID);
    });

    it("refuses a theme that does not exist", async () => {
      expect((await saveOwn({ p_theme_preference: "neon" })).error?.code).toBe(INVALID);
    });

    it("refuses a photo path of more than 2048 characters in the own folder", async () => {
      const path = `${ada.id}/`.padEnd(2049, "a");
      expect((await saveOwn({ p_avatar_url: path })).error?.code).toBe(INVALID);
    });

    it.each([
      ["the person", saveOwn, "Ada", "p_clear_avatar_url"],
      ["an admin", saveAsAdmin, "Augusta", "p_clear_avatar"],
    ])(
      "trims a name, and accepts and removes a photo of our storage, from %s",
      async (_who, save, name, removal) => {
        const photo = `${ada.id}/${name}.webp`;
        const added = await save({ p_first_name: ` ${name} `, p_avatar_url: photo });
        expect(added.error).toBeNull();
        expect(added.data).toMatchObject({ first_name: name, avatar_url: photo });
        const removed = await save({ [removal]: true });
        expect(removed.data).toMatchObject({ first_name: name, avatar_url: null });
      },
    );
  });
});
