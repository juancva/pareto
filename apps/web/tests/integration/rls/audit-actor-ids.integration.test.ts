// @vitest-environment node

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import { publicIdOf } from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { createSignedInPerson, type TestPerson } from "@/tests/utils/test-person";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const NAMES = ["admin", "standard", "revoked", "inactive", "actor", "other", "erased"] as const;

const newClient = (key: string | undefined) =>
  createClient(suiteAddress("SUPABASE_URL"), key || "unset", {
    auth: { persistSession: false, autoRefreshToken: false },
  });

describe.skipIf(!RUN)("the audit history of one person, found by ID (integration)", () => {
  const service = newClient(process.env.SUPABASE_SERVICE_ROLE_KEY);
  const action = `actor-ids.${randomUUID()}`;
  const people = {} as Record<(typeof NAMES)[number], TestPerson>;
  const publicIds = {} as Record<(typeof NAMES)[number], string>;
  let returned: TestPerson;

  const updateProfile = async (name: keyof typeof people, values: Record<string, unknown>) => {
    const { error } = await service.from("profiles").update(values).eq("id", people[name].id);
    if (error) throw new Error(`profile fixture failed: ${error.message}`);
  };

  const record = async (user_id: string, entity_id: string) => {
    const { data, error } = await service
      .from("audit_logs")
      .insert({ user_id, action, entity_type: "user", entity_id })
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
    for (const name of ["admin", "revoked", "inactive"] as const) {
      await updateProfile(name, { app_role: "admin" });
    }
    await updateProfile("revoked", { app_role: "standard" });
    await updateProfile("inactive", {
      is_active: false,
      deactivated_at: new Date().toISOString(),
    });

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

  async function find(args: Record<string, unknown>, client = people.admin.client) {
    const { data, error } = await client.rpc("get_admin_audit_logs", {
      p_action: action,
      ...args,
    });
    return { code: error?.code, ids: data?.data.map(({ id }: { id: string }) => id), page: data };
  }

  it("gives what that person did and what was done to them", async () => {
    for (const p_search of [publicIds.actor, ` ${publicIds.actor} `]) {
      const both = await find({ p_search });
      expect(both.ids).toEqual([entries.aboutActor, entries.byActor]);
      expect(both.page).toMatchObject({
        total_count: 2,
        data: [
          { entity_type: "user", entity_id: publicIds.actor },
          { user_id: people.actor.id, user_public_id: publicIds.actor },
        ],
      });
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
      expect(await find({ p_search: id })).toMatchObject({ code: undefined, ids: [] });
    }
  });

  it("keeps the history of an erased person under their ID, and gives none to a new account of the same address", async () => {
    const { ids, page } = await find({ p_search: publicIds.erased });
    expect(ids).toEqual([entries.byErased]);
    expect(page.data[0]).toMatchObject({
      user_id: people.erased.id,
      user_public_id: publicIds.erased,
      user_first_name: null,
      user_email: null,
    });
    const again = await publicIdOf(service, "profiles", returned.id);
    expect(again).not.toBe(publicIds.erased);
    expect((await find({ p_search: again })).ids).toEqual([]);
    expect((await find({ p_search: people.erased.email })).ids).toEqual([]);
  });

  it("still searches the text of the entries and the people", async () => {
    expect((await find({ p_search: people.actor.email })).ids).toEqual([entries.byActor]);
    expect((await find({ p_search: action.slice(0, 20) })).ids).toHaveLength(3);
  });

  it("refuses everyone who is not an active App Admin before it looks at the ID", async () => {
    const visitor = newClient(process.env.SUPABASE_PUBLISHABLE_KEY);
    const { standard, revoked, inactive } = people;
    for (const client of [visitor, standard.client, revoked.client, inactive.client]) {
      for (const id of [publicIds.actor, publicIds.erased, "user_x"]) {
        expect((await find({ p_search: id }, client)).code).toBe("42501");
      }
      const { data } = await client.from("audit_logs").select("id").eq("action", action);
      expect(data ?? []).toEqual([]);
    }
  });
});
