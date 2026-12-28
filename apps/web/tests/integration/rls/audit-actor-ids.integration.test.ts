// @vitest-environment node

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { createSignedInPerson, type TestPerson } from "@/tests/utils/test-person";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const NAMES = ["admin", "standard", "revoked", "inactive", "actor", "decoy", "erased"] as const;
const REFUSED = { code: "UID01", ids: undefined };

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
    const { data } = await service
      .from("profiles")
      .select("id, public_id")
      .in(
        "id",
        NAMES.map((name) => people[name].id),
      );
    for (const name of NAMES) {
      publicIds[name] = data?.find(({ id }) => id === people[name].id)?.public_id;
    }
    for (const name of ["admin", "revoked", "inactive"] as const) {
      await updateProfile(name, { app_role: "admin" });
    }
    await updateProfile("revoked", { app_role: "standard" });
    await updateProfile("inactive", {
      is_active: false,
      deactivated_at: new Date().toISOString(),
    });
    await updateProfile("decoy", { first_name: people.actor.id, last_name: publicIds.actor });

    entries.byActor = await record(people.actor.id, "one");
    entries.aboutActor = await record(people.decoy.id, people.actor.id);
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

  it("gives the history of that person alone, for each way to write the ID", async () => {
    const { id } = people.actor;
    for (const args of [
      { p_user_public_id: publicIds.actor },
      { p_user_id: id },
      { p_search: publicIds.actor },
      { p_search: `user_${id}` },
      { p_search: ` ${publicIds.actor} ` },
    ]) {
      const { ids, page } = await find(args);
      expect(ids).toEqual([entries.byActor]);
      expect(page).toMatchObject({
        total_count: 1,
        data: [{ user_id: id, user_public_id: publicIds.actor }],
      });
    }
  });

  it("finds a bare UUID also as the subject or the ID of an entry, never inside a name", async () => {
    for (const uuid of [people.actor.id, people.actor.id.toUpperCase()]) {
      const { ids, page } = await find({ p_search: uuid });
      expect(ids).toEqual([entries.aboutActor, entries.byActor]);
      expect(page.total_count).toBe(2);
    }
    expect((await find({ p_search: entries.byActor })).ids).toEqual([entries.byActor]);
  });

  it("answers the same for every ID that names nobody, and never with other entries", async () => {
    const { actor, erased } = publicIds;
    const unavailable = [
      erased,
      "user_1111111111111111",
      actor.slice(0, -1),
      actor.toLowerCase(),
      actor.replace("user_", "org_"),
      `org_${people.actor.id}`,
      `user_${people.actor.id.toUpperCase()}`,
    ];
    for (const id of unavailable) {
      expect(await find({ p_search: id })).toMatchObject(REFUSED);
      expect(await find({ p_user_public_id: id })).toMatchObject(REFUSED);
    }
    expect(await find({ p_user_public_id: people.actor.id })).toMatchObject(REFUSED);
    expect(await find({ p_user_public_id: actor, p_user_id: people.actor.id })).toMatchObject({
      code: "22023",
    });
  });

  it("keeps the history of an erased person under their UUID, and gives none to a new account of the same address", async () => {
    const { id } = people.erased;
    for (const args of [{ p_search: id }, { p_search: `user_${id}` }, { p_user_id: id }]) {
      const { ids, page } = await find(args);
      expect(ids).toEqual([entries.byErased]);
      expect(page.data[0]).toMatchObject({
        user_id: id,
        user_public_id: null,
        user_first_name: null,
        user_email: null,
      });
    }
    expect((await find({ p_user_id: returned.id })).ids).toEqual([]);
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
        expect((await find({ p_user_public_id: id }, client)).code).toBe("42501");
      }
      const { data } = await client.from("audit_logs").select("id").eq("action", action);
      expect(data ?? []).toEqual([]);
    }
  });
});
