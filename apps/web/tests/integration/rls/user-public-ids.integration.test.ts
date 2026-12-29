// @vitest-environment node

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import { publicIdOf } from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { runSqlLocally } from "@/tests/utils/run-sql";
import { createSignedInPerson, type TestPerson } from "@/tests/utils/test-person";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const PUBLIC_ID = /^user_[1-9A-HJ-NP-Za-km-z]{16}$/;

const newClient = (key: string | undefined) =>
  createClient(suiteAddress("SUPABASE_URL"), key || "unset", {
    auth: { persistSession: false, autoRefreshToken: false },
  });

const CHOSEN = "user_2222222222222222";

describe.skipIf(!RUN)("who finds a person by ID (integration)", () => {
  const service = newClient(process.env.SUPABASE_SERVICE_ROLE_KEY);
  const people = {} as Record<
    "admin" | "standard" | "formerAdmin" | "inactiveAdmin" | "target",
    TestPerson
  >;
  let targetPublicId: string;

  const setProfile = async (name: keyof typeof people, values: Record<string, unknown>) => {
    const { error } = await service.from("profiles").update(values).eq("id", people[name].id);
    if (error) throw new Error(`profile fixture failed: ${error.message}`);
  };

  beforeAll(async () => {
    for (const name of ["admin", "standard", "formerAdmin", "inactiveAdmin", "target"] as const) {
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
    targetPublicId = await publicIdOf(service, "profiles", people.target.id);
    await setProfile("target", {
      first_name: "Ángela",
      last_name: `Find ${people.target.id.slice(0, 8)}`,
    });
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

  it("gives an App Admin that person alone for their ID, with spaces around it too", async () => {
    expect(targetPublicId).toMatch(PUBLIC_ID);
    for (const text of [targetPublicId, ` ${targetPublicId} `]) {
      const { data } = await search(people.admin.client, text);
      expect(data).toMatchObject({
        total: 1,
        data: [{ id: people.target.id, public_id: targetPublicId }],
      });
    }
  });

  it("finds nobody for an ID that is not exact, nor for the UUID", async () => {
    const wrong = [
      targetPublicId.slice(0, -1),
      `${targetPublicId}1`,
      targetPublicId.replace("user_", "org_"),
      people.target.id,
    ];
    for (const text of wrong) expect(await found(text)).toEqual([]);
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
      expect((await search(client, targetPublicId)).error?.code).toBe("42501");
      const { data } = await client.from("profiles").select("id").eq("public_id", targetPublicId);
      expect(data ?? []).toEqual([]);
    }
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

  it("gives another ID to a new account with the address of an erased one", async () => {
    const email = `again-${randomUUID()}@example.test`;
    const given: string[] = [];
    for (let account = 0; account < 2; account += 1) {
      const { data } = await service.auth.admin.createUser({ email, email_confirm: true });
      const id = data.user?.id ?? "";
      given.push(await publicIdOf(service, "profiles", id));
      await deleteTestColleagues(service, [id]);
    }
    expect(given[0]).toMatch(PUBLIC_ID);
    expect(given[1]).not.toBe(given[0]);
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
      for (const { public_id } of data ?? []) expect(public_id).toMatch(PUBLIC_ID);
    } finally {
      await deleteTestColleagues(service, ids);
    }
  });

  it("finds one by its index", () => {
    const plan = runSqlLocally(
      `set enable_seqscan = off; explain select id from public.profiles where public_id = '${CHOSEN}'`,
    );
    expect(plan).toContain("profiles_public_id_key");
  });
});
