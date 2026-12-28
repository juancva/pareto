// @vitest-environment node

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import { NO_GENERATOR, generatorAnswers, undone } from "@/tests/utils/public-id-generator";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { runSqlLocally } from "@/tests/utils/run-sql";
import { createSignedInPerson, type TestPerson } from "@/tests/utils/test-person";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const SHORT_ID = /^user_[1-9A-HJ-NP-Za-km-z]{16}$/;

const newClient = (key: string | undefined) =>
  createClient(suiteAddress("SUPABASE_URL"), key || "unset", {
    auth: { persistSession: false, autoRefreshToken: false },
  });

const TAKEN = "user_1111111111111111";
const FREE = "user_2222222222222222";
const EMAIL = `same-${randomUUID()}@example.test`;
const TAKE = `insert into identity_private.issued_public_ids (public_id) values ('${TAKEN}')`;
const SIGN_UP = `insert into auth.users (id, email, aud, role, email_confirmed_at)
  values (gen_random_uuid(), '${EMAIL}', 'authenticated', 'authenticated', now())`;
const SIGN_UP_TWO_MORE = `insert into auth.users (id, email, aud, role, email_confirmed_at)
  select gen_random_uuid(), n || '-${EMAIL}', 'authenticated', 'authenticated', now()
  from generate_series(1, 2) n`;
const GENERATION_OFF = `do $$ begin perform identity_private.set_public_id_generation(false); end $$`;
const OUTCOME = `select json_build_object(
  'publicIds', (select json_agg(public_id) from public.profiles where email = '${EMAIL}'),
  'calls', (select last_value from identity_private.calls),
  'logged', (select coalesce(json_agg(json_build_object('message', message, 'context', context)), '[]')
             from public.system_logs where source = 'trigger.set_public_id' and created_at = now()))`;

const problem = (reason: string) => ({
  message: "A row was saved without its short ID and waits for repair",
  context: { type: "user", reason },
});

describe.skipIf(!RUN)("how a person receives their short ID at sign-up (integration)", () => {
  it.each([
    ["after four taken ones", 4, FREE, []],
    ["not after five taken ones", 5, null, [problem("five_collisions")]],
  ])("signs the person up once, with the ID %s", (_case, taken, publicId, logged) => {
    const answers = generatorAnswers(
      `return case when v_call <= ${taken} then '${TAKEN}' else '${FREE}' end;`,
    );
    expect(undone(`${TAKE}; ${answers}; ${SIGN_UP}; ${OUTCOME}`)).toEqual({
      publicIds: [publicId],
      calls: 5,
      logged,
    });
  });

  it("never gives the ID of an erased account again, even to the same address", () => {
    const answers = generatorAnswers(
      `return case when v_call <= 2 then '${TAKEN}' else '${FREE}' end;`,
    );
    const erase = `
      delete from public.profiles where email = '${EMAIL}';
      delete from auth.users where email = '${EMAIL}'`;
    expect(undone(`${answers}; ${SIGN_UP}; ${erase}; ${SIGN_UP}; ${OUTCOME}`)).toEqual({
      publicIds: [FREE],
      calls: 3,
      logged: [],
    });
  });

  it("signs the person up while the random generator is missing, and says so", () => {
    expect(undone(`${NO_GENERATOR}; ${SIGN_UP}; ${OUTCOME}`)).toMatchObject({
      publicIds: [null],
      logged: [problem("generator_unavailable")],
    });
  });

  it("signs the person up without the ID, and reports nothing, while generation is off", () => {
    const off = `create sequence identity_private.calls; ${GENERATION_OFF}`;
    expect(undone(`${off}; ${SIGN_UP}; ${OUTCOME}`)).toMatchObject({
      publicIds: [null],
      logged: [],
    });
  });

  it("refuses the sign-up when something else fails", () => {
    const broken = generatorAnswers("return (1 / 0)::text;");
    expect(() => undone(`${broken}; ${SIGN_UP}; ${OUTCOME}`)).toThrow(/Could not create/);
  });

  it("fills the missing ones once, a batch at a time, without touching the profile or telling anyone", () => {
    const answer = undone(`
      ${GENERATION_OFF}; ${SIGN_UP}; ${SIGN_UP_TWO_MORE};
      alter table public.profiles disable trigger user;
      update public.profiles set updated_at = '2020-01-01', updated_by = id where public_id is null;
      alter table public.profiles enable trigger user;
      do $$ begin perform identity_private.set_public_id_generation(true); end $$;
      create temp table before_fill as select id, public_id, to_jsonb(p) - 'public_id' as kept from public.profiles p;
      create temp table notices as select count(*) from realtime.messages;
      create temp table filled (batch serial, n int);
      insert into filled (n) select identity_private.fill_profile_public_ids(2);
      insert into filled (n) select identity_private.fill_profile_public_ids(2);
      insert into filled (n) select identity_private.fill_profile_public_ids(2);
      select json_build_object(
        'missing', (select profiles from identity_private.count_missing_public_ids()),
        'filled', (select json_agg(n order by batch) from filled),
        'reassigned', (select count(*) from before_fill b join public.profiles p using (id) where b.public_id <> p.public_id),
        'touched', (select count(*) from before_fill b join public.profiles p using (id) where to_jsonb(p) - 'public_id' <> b.kept),
        'notices', (select count(*) from realtime.messages) - (select count from notices))`);
    expect(answer).toEqual({
      missing: 0,
      filled: [2, 1, 0],
      reassigned: 0,
      touched: 0,
      notices: 0,
    });
  });

  it("allows the compact output only once nobody is missing an ID", () => {
    const fill = `
      perform identity_private.fill_profile_public_ids(100000);
      perform identity_private.fill_organization_public_ids(100000)`;
    const compact = `perform identity_private.set_public_id_output('compact')`;
    const output = `select value from public.app_settings where key = 'public_id_output'`;
    expect(undone(`do $$ begin ${fill}; ${compact}; end $$; ${output}`)).toBe("compact");
    expect(() =>
      undone(
        `${GENERATION_OFF}; ${SIGN_UP}; do $$ begin
          perform identity_private.fill_organization_public_ids(0); ${compact}; end $$; ${output}`,
      ),
    ).toThrow(/have no short ID yet/);
  });
});

describe.skipIf(!RUN)("who finds a person by ID (integration)", () => {
  const service = newClient(process.env.SUPABASE_SERVICE_ROLE_KEY);
  const people = {} as Record<
    "admin" | "standard" | "formerAdmin" | "inactiveAdmin" | "target" | "decoy",
    TestPerson
  >;
  let targetPublicId: string;

  const setProfile = async (name: keyof typeof people, values: Record<string, unknown>) => {
    const { error } = await service.from("profiles").update(values).eq("id", people[name].id);
    if (error) throw new Error(`profile fixture failed: ${error.message}`);
  };

  beforeAll(async () => {
    for (const name of [
      "admin",
      "standard",
      "formerAdmin",
      "inactiveAdmin",
      "target",
      "decoy",
    ] as const) {
      people[name] = await createSignedInPerson(service, `find-${name.toLowerCase()}`);
    }
    for (const name of ["admin", "formerAdmin", "inactiveAdmin"] as const) {
      await setProfile(name, { app_role: "admin" });
    }
    await setProfile("formerAdmin", { app_role: "standard" });
    await setProfile("inactiveAdmin", {
      is_active: false,
      deactivated_at: new Date().toISOString(),
    });
    const { data } = await service
      .from("profiles")
      .select("public_id")
      .eq("id", people.target.id)
      .single();
    targetPublicId = data?.public_id;
    await setProfile("target", {
      first_name: "Ángela",
      last_name: `Find ${people.target.id.slice(0, 8)}`,
    });
    await setProfile("decoy", { first_name: people.target.id, last_name: targetPublicId });
  });

  afterAll(() =>
    deleteTestColleagues(
      service,
      Object.values(people).map(({ id }) => id),
    ),
  );

  const search = (client: SupabaseClient, p_search: string) =>
    client.rpc("get_admin_users", { p_search });
  const found = async (text: string) => {
    const { data, error } = await search(people.admin.client, text);
    expect(error).toBeNull();
    return data.data.map(({ id }: { id: string }) => id);
  };

  it("gives an App Admin that person alone, for each way to write the ID", async () => {
    expect(targetPublicId).toMatch(SHORT_ID);
    const { id } = people.target;
    for (const selector of [targetPublicId, id, `user_${id}`, ` ${targetPublicId} `]) {
      const { data } = await search(people.admin.client, selector);
      expect(data).toMatchObject({ total: 1, data: [{ id, public_id: targetPublicId }] });
    }
  });

  it("never turns an ID that names nobody into a search of the text", async () => {
    const { id } = people.target;
    const wrong = [
      targetPublicId.slice(0, -1),
      `${targetPublicId}1`,
      targetPublicId.toUpperCase(),
      targetPublicId.replace("user_", "org_"),
      `org_${id}`,
      `user_${id.toUpperCase()}`,
      `user_${id.slice(0, -1)}`,
      randomUUID(),
    ];
    await setProfile("decoy", { last_name: wrong.slice(0, 5).join(" ").slice(0, 100) });
    for (const selector of wrong) expect(await found(selector)).toEqual([]);
  });

  it("still finds people by name, without accents, and by address", async () => {
    const { id, email } = people.target;
    expect(await found("angela")).toContain(id);
    expect(await found(`Find ${id.slice(0, 8)}`)).toEqual([id]);
    expect(await found(email)).toEqual([id]);
    expect(await found(email.slice(0, 30))).toEqual([id]);
  });

  it("refuses everyone else, who learn nothing from the table either", async () => {
    const visitor = newClient(process.env.SUPABASE_PUBLISHABLE_KEY);
    const others = { visitor, ...people } as Record<string, unknown>;
    for (const name of ["visitor", "standard", "formerAdmin", "inactiveAdmin"]) {
      const client = name === "visitor" ? visitor : (others[name] as TestPerson).client;
      for (const selector of [targetPublicId, people.target.id]) {
        expect((await search(client, selector)).error?.code).toBe("42501");
      }
      const { data } = await client.from("profiles").select("id").eq("public_id", targetPublicId);
      expect(data ?? []).toEqual([]);
    }
  });

  it("lets nobody choose or change an ID, not even the server", async () => {
    const { client, id } = people.target;
    for (const writer of [client, people.admin.client, service]) {
      for (const public_id of [FREE, null]) {
        const { error } = await writer.from("profiles").update({ public_id }).eq("id", id);
        expect(error?.code).toBe("42501");
      }
    }
    const chosen = { id: randomUUID(), email: `chosen-${id}@example.test`, public_id: FREE };
    expect((await service.from("profiles").insert(chosen)).error?.code).toBe("42501");
  });

  it("gives each of many people who sign up at once an ID of their own", async () => {
    const created = await Promise.all(
      Array.from({ length: 8 }, () =>
        service.auth.admin.createUser({
          email: `crowd-${randomUUID()}@example.test`,
          email_confirm: true,
        }),
      ),
    );
    const ids = created.map(({ data }) => data.user?.id);
    try {
      const { data } = await service
        .from("profiles")
        .select("public_id")
        .in("id", ids as string[]);
      expect(data).toHaveLength(8);
      expect(new Set(data?.map(({ public_id }) => public_id)).size).toBe(8);
      for (const { public_id } of data ?? []) expect(public_id).toMatch(SHORT_ID);
    } finally {
      await deleteTestColleagues(service, ids);
    }
  });

  it("finds one by its index", () => {
    const plan = runSqlLocally(
      `set enable_seqscan = off; explain select id from public.profiles where public_id = '${FREE}'`,
    );
    expect(plan).toContain("profiles_public_id_key");
  });
});
