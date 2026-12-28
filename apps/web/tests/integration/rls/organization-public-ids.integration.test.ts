// @vitest-environment node

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import { createOrganization, ownOrganizationId, setMembership } from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { runSqlLocally } from "@/tests/utils/run-sql";
import { createSignedInPerson, type TestPerson } from "@/tests/utils/test-person";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const SHORT_ID = /^org_[1-9A-HJ-NP-Za-km-z]{16}$/;
const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

const newClient = (key: string | undefined) =>
  createClient(suiteAddress("SUPABASE_URL"), key || "unset", {
    auth: { persistSession: false, autoRefreshToken: false },
  });

const undone = (sql: string) =>
  JSON.parse(runSqlLocally(`\\set QUIET on\nbegin; ${sql}; rollback;`)) as Record<string, unknown>;

const generatorAnswers = (body: string) => `
  create sequence identity_private.calls;
  create or replace function identity_private.new_public_id(p_type text) returns text
    language plpgsql set search_path = '' as $stub$
    declare v_call bigint := nextval('identity_private.calls');
    begin ${body} end $stub$`;

const TAKEN = "org_1111111111111111";
const FREE = "org_2222222222222222";
const ID = randomUUID();
const TAKE = `insert into identity_private.issued_public_ids (public_id) values ('${TAKEN}')`;
const CREATE = `insert into public.organizations (id, name) values ('${ID}', 'Secret name')`;
const OUTCOME = `select json_build_object(
  'publicId', (select public_id from public.organizations where id = '${ID}'),
  'created', (select count(*) from public.organizations where id = '${ID}'),
  'calls', (select last_value from identity_private.calls),
  'logged', (select coalesce(json_agg(json_build_object('level', level, 'message', message, 'context', context)), '[]')
             from public.system_logs where source = 'trigger.assign_public_id' and created_at = now()))`;

const problem = (reason: string) => ({
  level: "error",
  message: "A row was saved without its short ID and waits for repair",
  context: { type: "org", reason },
});

describe.skipIf(!RUN)("how an organization receives its short ID (integration)", () => {
  it("tries again when an ID was given out before, even to an organization now erased", () => {
    const taken = `${TAKE}; ${generatorAnswers(`return case when v_call < 5 then '${TAKEN}' else '${FREE}' end;`)}`;
    expect(undone(`${taken}; ${CREATE}; ${OUTCOME}`)).toEqual({
      publicId: FREE,
      created: 1,
      calls: 5,
      logged: [],
    });
  });

  it("creates the organization once, without the ID, after five taken ones", () => {
    const taken = `${TAKE}; ${generatorAnswers(`return '${TAKEN}';`)}`;
    expect(undone(`${taken}; ${CREATE}; ${OUTCOME}`)).toEqual({
      publicId: null,
      created: 1,
      calls: 5,
      logged: [problem("five_collisions")],
    });
  });

  it("creates it without the ID while the random generator is missing", () => {
    const missing = `
      create sequence identity_private.calls;
      select replace(pg_get_functiondef(oid), 'extensions.gen_random_bytes', 'extensions.missing_random_bytes') as body
      from pg_proc where oid = 'identity_private.new_public_id(text)'::regprocedure \\gset
      :body`;
    expect(undone(`${missing}; ${CREATE}; ${OUTCOME}`)).toMatchObject({
      publicId: null,
      created: 1,
      logged: [problem("generator_unavailable")],
    });
  });

  it("creates it without the ID, and reports nothing, while the operator keeps generation off", () => {
    const off = `create sequence identity_private.calls; do $$ begin perform identity_private.set_public_id_generation(false); end $$`;
    expect(undone(`${off}; ${CREATE}; ${OUTCOME}`)).toMatchObject({
      publicId: null,
      created: 1,
      logged: [],
    });
  });

  it("creates nothing when something else fails, or when the ID is not well formed", () => {
    const broken = generatorAnswers("return (1 / 0)::text;");
    expect(() => undone(`${broken}; ${CREATE}; ${OUTCOME}`)).toThrow(/division by zero/);
    const malformed = generatorAnswers("return 'org_0000000000000000';");
    expect(() => undone(`${malformed}; ${CREATE}; ${OUTCOME}`)).toThrow(
      /organizations_public_id_format/,
    );
  });

  it("uses every character of the alphabet equally often", () => {
    const counts = JSON.parse(
      runSqlLocally(`
        select json_object_agg(letter, times) from (
          select letter, count(*) as times
          from generate_series(1, 5000) n, identity_private.new_public_id(case when n > 0 then 'org' end) id,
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

  it("fills the missing ones in batches, without touching the row or telling anyone", () => {
    const answer = undone(`
      do $$ begin
        perform identity_private.set_public_id_generation(false);
        insert into public.organizations (name, updated_at) select 'Old ' || n, '2020-01-01' from generate_series(1, 5) n;
        perform identity_private.set_public_id_generation(true);
      end $$;
      create temp table before_fill as select id, to_jsonb(o) - 'public_id' as kept from public.organizations o where public_id is null;
      create temp table notices as select count(*) from realtime.messages;
      create temp table filled as select identity_private.fill_organization_public_ids(2) as n;
      insert into filled select identity_private.fill_organization_public_ids(1000);
      insert into filled select identity_private.fill_organization_public_ids(1000);
      select json_build_object(
        'waiting', (select count(*) from before_fill),
        'filled', (select json_agg(n) from filled),
        'missing', (select count(*) from public.organizations where public_id is null),
        'touched', (select count(*) from before_fill b join public.organizations o using (id) where to_jsonb(o) - 'public_id' <> b.kept),
        'notices', (select count(*) from realtime.messages) - (select count from notices))`);
    const waiting = answer.waiting as number;
    expect(waiting).toBeGreaterThanOrEqual(5);
    expect(answer).toMatchObject({
      filled: [2, waiting - 2, 0],
      missing: 0,
      touched: 0,
      notices: 0,
    });
  });

  it("cannot fill while the operator keeps generation off", () => {
    expect(() =>
      undone(`
        do $$ begin
          perform identity_private.set_public_id_generation(false);
          insert into public.organizations (name) values ('Waits');
          perform identity_private.fill_organization_public_ids();
        end $$`),
    ).toThrow(/turned the generation of short IDs off/);
  });

  it("refuses a change of anything else together with the ID", () => {
    expect(() =>
      undone(`
        do $$ begin
          perform identity_private.set_public_id_generation(false);
          insert into public.organizations (id, name) values ('${ID}', 'Waits');
          update public.organizations set public_id = '${FREE}', name = 'Other' where id = '${ID}';
        end $$`),
    ).toThrow(/changes nothing else/);
  });

  it("finds one by its index", () => {
    const plan = runSqlLocally(`
      set enable_seqscan = off;
      explain select id from public.organizations where public_id = '${FREE}'`);
    expect(plan).toContain("Index Scan using organizations_public_id_key");
  });
});

describe.skipIf(!RUN)("who can use the short ID of an organization (integration)", () => {
  const service = newClient(process.env.SUPABASE_SERVICE_ROLE_KEY);
  const people = {} as Record<"member" | "outsider" | "former" | "deactivated", TestPerson>;
  let organizationId: string;
  let publicId: string;

  beforeAll(async () => {
    organizationId = await createOrganization(service, "Short");
    for (const name of ["member", "outsider", "former", "deactivated"] as const) {
      people[name] = await createSignedInPerson(service, `short-${name}`);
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
    const { data } = await service
      .from("organizations")
      .select("public_id")
      .eq("id", organizationId)
      .single();
    publicId = data?.public_id;
  });

  afterAll(async () => {
    await deleteTestColleagues(
      service,
      Object.values(people).map(({ id }) => id),
    );
    await service.from("organizations").delete().eq("id", organizationId);
  });

  const find = async (client: SupabaseClient, args: Record<string, string>) =>
    (await client.rpc("find_my_organization", args)).data;

  it("answers a member with the same organization for each ID, in the list too", async () => {
    expect(publicId).toMatch(SHORT_ID);
    const { client } = people.member;
    const found = { id: organizationId, public_id: publicId };
    expect(await find(client, { p_public_id: publicId })).toEqual(found);
    expect(await find(client, { p_id: organizationId })).toEqual(found);
    expect((await client.rpc("get_my_organizations")).data).toEqual([
      expect.objectContaining(found),
    ]);
  });

  it("answers nothing for an ID that is not exact, or for two at once", async () => {
    const { client } = people.member;
    const otherCase = publicId.replace(/[a-z](?=[^a-z]*$)|[A-Z](?=[^A-Z]*$)/g, (letter) =>
      letter === letter.toLowerCase() ? letter.toUpperCase() : letter.toLowerCase(),
    );
    expect(otherCase).not.toBe(publicId);
    for (const wrong of [otherCase, publicId.replace("org_", "user_"), `${publicId} `, "%", ""]) {
      expect(await find(client, { p_public_id: wrong })).toBeNull();
    }
    expect(await find(client, { p_id: organizationId, p_public_id: publicId })).toBeNull();
    expect(await find(client, {})).toBeNull();
  });

  it.each(["outsider", "former", "deactivated"] as const)(
    "tells %s who knows the ID the same as about one that does not exist, and changes nothing",
    async (name) => {
      const { client } = people[name];
      expect(await find(client, { p_public_id: publicId })).toBeNull();
      expect(await find(client, { p_public_id: "org_1111111111111111" })).toBeNull();
      const direct = await client.from("organizations").select("id").eq("public_id", publicId);
      expect(direct.data).toEqual([]);
      const rename = { p_org_id: organizationId, p_name: "Taken over" };
      expect((await client.rpc("update_organization_name", rename)).error).not.toBeNull();
    },
  );

  it("refuses a visitor", async () => {
    const visitor = newClient(process.env.SUPABASE_PUBLISHABLE_KEY);
    const { error } = await visitor.rpc("find_my_organization", { p_public_id: publicId });
    expect(error?.code).toBe("42501");
  });

  it("lets nobody choose, change or erase an ID, not even the server", async () => {
    const chosen = { name: "Chosen", public_id: "org_2222222222222222" };
    for (const client of [people.member.client, service]) {
      expect((await client.from("organizations").insert(chosen)).error?.code).toBe("42501");
      for (const public_id of [chosen.public_id, null]) {
        const changed = await client
          .from("organizations")
          .update({ public_id })
          .eq("id", organizationId);
        expect(changed.error?.code).toBe("42501");
      }
    }
    expect(
      (await service.from("organizations").update({ name: "Short" }).eq("id", organizationId))
        .error,
    ).toBeNull();
  });

  it("keeps an ID reserved after its organization is erased, without a link to it", async () => {
    const id = await createOrganization(service, "Erased");
    const { data } = await service.from("organizations").select("public_id").eq("id", id).single();
    await service.from("organizations").delete().eq("id", id);
    const reserved = runSqlLocally(
      `select to_jsonb(i) from identity_private.issued_public_ids i where public_id = '${data?.public_id}'`,
    );
    expect(JSON.parse(reserved)).toEqual({ public_id: data?.public_id });
  });

  it("creates one organization with one ID when two first visits happen at once", async () => {
    const { client, id } = people.outsider;
    const [first, second] = await Promise.all([
      ownOrganizationId(client),
      ownOrganizationId(client),
    ]);
    expect(second).toBe(first);
    const { data } = await service.from("organizations").select("public_id").eq("created_by", id);
    expect(data).toEqual([{ public_id: expect.stringMatching(SHORT_ID) }]);
  });
});
