import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import { publicIdOf } from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { createSignedInPerson, setProfile, type TestPerson } from "@/tests/utils/test-person";
import { serviceClient } from "@/tests/utils/suite-clients";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const NAMES = ["admin", "actor", "other", "erased"] as const;

describe.skipIf(!RUN)("the audit history of one person, found by ID (integration)", () => {
  const service = serviceClient();
  const action = `actor-ids.${randomUUID()}`;
  const people = {} as Record<(typeof NAMES)[number], TestPerson>;
  const publicIds = {} as Record<(typeof NAMES)[number], string>;
  let returned: TestPerson;

  const record = async (actor_id: string, entity_id: string) => {
    const { data, error } = await service
      .from("audit_logs")
      .insert({ actor_id, action, entity_type: "user", entity_id })
      .select("id")
      .single();
    if (error) throw new Error(`audit fixture failed: ${error.message}`);
    return data.id as string;
  };

  const entries = {} as Record<"byActor" | "aboutActor" | "byErased", string>;

  beforeAll(async () => {
    for (const name of NAMES) people[name] = await createSignedInPerson(service, `audit-${name}`);
    for (const name of NAMES) {
      publicIds[name] = await publicIdOf(service, "profiles", people[name].id);
    }
    await setProfile(service, people.admin.id, { app_role: "admin" });

    entries.byActor = await record(people.actor.id, "one");
    entries.aboutActor = await record(people.other.id, people.actor.id);
    entries.byErased = await record(people.erased.id, "three");

    await deleteTestColleagues(service, [people.erased.id]);
    const again = await service.auth.admin.createUser({
      email: people.erased.email,
      email_confirm: true,
    });
    if (again.error) throw new Error(`second sign-up failed: ${again.error.message}`);
    returned = { ...people.erased, id: again.data.user.id };
  }, 60_000);

  afterAll(() =>
    deleteTestColleagues(service, [
      ...NAMES.filter((name) => name !== "erased").map((name) => people[name].id),
      returned.id,
    ]),
  );

  async function find(p_search: string) {
    const { data, error } = await people.admin.client.rpc("get_admin_audit_logs", {
      p_action: action,
      p_search,
    });
    expect(error).toBeNull();
    return { ids: data.data.map(({ id }: { id: string }) => id), page: data };
  }

  it("gives what that person did and what was done to them", async () => {
    for (const p_search of [publicIds.actor, ` ${publicIds.actor} `]) {
      const both = await find(p_search);
      expect(both.ids).toEqual([entries.aboutActor, entries.byActor]);
      expect(both.page).toMatchObject({
        total_count: 2,
        data: [
          { entity_type: "user", entity_id: publicIds.actor },
          { actor_public_id: publicIds.actor },
        ],
      });
      expect(JSON.stringify(both.page)).not.toContain(people.actor.id);
    }
  });

  it("answers an empty list for every ID that names nobody, the UUID too", async () => {
    const { actor } = publicIds;
    const unknown = [
      "user_1111111111111111",
      `${actor}1`,
      actor.replace("user_", "org_"),
      people.actor.id,
    ];
    for (const id of unknown) {
      expect((await find(id)).ids).toEqual([]);
    }
  });

  it("keeps the history of an erased person under their ID, and gives none to a new account of the same address", async () => {
    const { ids, page } = await find(publicIds.erased);
    expect(ids).toEqual([entries.byErased]);
    expect(page.data[0]).toMatchObject({
      actor_public_id: publicIds.erased,
      actor_first_name: null,
      actor_email: null,
    });
    const again = await publicIdOf(service, "profiles", returned.id);
    expect(again).not.toBe(publicIds.erased);
    expect((await find(publicIds.erased.slice(0, -1))).ids).toEqual([]);
    expect((await find(again)).ids).toEqual([]);
    expect((await find(people.erased.email)).ids).toEqual([]);
  });
});
