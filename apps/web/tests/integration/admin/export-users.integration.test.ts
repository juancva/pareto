import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { runSqlLocally } from "@/tests/utils/run-sql";
import { serviceClient } from "@/tests/utils/suite-clients";
import { createSignedInPerson, setProfile, type TestPerson } from "@/tests/utils/test-person";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const RUN_ID = randomUUID().slice(0, 8);
const MAX_ROWS = 20_000;
const MAX_BYTES = 10_000_000;
const TOO_LARGE = "EXP01";

const crowd = {
  overOnePage: `over-one-page-${RUN_ID}`,
  atTheRowLimit: `at-the-row-limit-${RUN_ID}`,
  overTheByteLimit: `over-the-byte-limit-${RUN_ID}`,
};

function insertCrowd(name: string, count: number, columns = "null, null") {
  runSqlLocally(`
    begin;
    set local session_replication_role = replica;
    insert into public.profiles (id, email, first_name, last_name, app_role, created_at)
    select gen_random_uuid(), '${name}-' || n || '@example.test', ${columns},
           case when n % 4 = 0 then 'admin' else 'standard' end, now() - n * interval '1 minute'
    from generate_series(1, ${count}) n;
    commit;
  `);
}

describe.skipIf(!RUN)("export_admin_users (integration)", () => {
  const service = serviceClient();
  let admin: TestPerson;
  let person: TestPerson;

  beforeAll(async () => {
    admin = await createSignedInPerson(service, `export-admin-${RUN_ID}`);
    await setProfile(service, admin.id, { app_role: "admin" });
    person = await createSignedInPerson(service, `export-person-${RUN_ID}`);
    await setProfile(service, person.id, { first_name: "Zoë", last_name: `Peña ${RUN_ID}` });
    insertCrowd(crowd.overOnePage, 1_201);
    insertCrowd(crowd.atTheRowLimit, MAX_ROWS);
    insertCrowd(crowd.overTheByteLimit, 10_000, "repeat('😀', 100), repeat('😀', 100)");
  });

  afterAll(async () => {
    runSqlLocally(`
      begin;
      set local session_replication_role = replica;
      delete from public.profiles where email like '%-${RUN_ID}-%@example.test' and id not in ('${admin.id}', '${person.id}');
      commit;
    `);
    await deleteTestColleagues(service, [admin.id, person.id]);
  });

  const exportUsers = (args: { p_search?: string; p_role?: string; p_status?: string }) =>
    admin.client.rpc("export_admin_users", args);

  async function auditRows() {
    const { data, error } = await service
      .from("audit_logs")
      .select("action, entity_type, entity_id, before_data, after_data")
      .eq("user_id", admin.id)
      .eq("action", "user.list_exported")
      .order("created_at");
    if (error) throw new Error(error.message);
    return data;
  }

  async function everyPageOfTheList(filters: object) {
    const emails: string[] = [];
    for (let page = 1, pages = 1; page <= pages; page++) {
      const { data, error } = await admin.client.rpc("get_admin_users", {
        ...filters,
        p_page: page,
        p_page_size: 100,
      });
      expect(error).toBeNull();
      pages = data.total_pages;
      emails.push(...data.data.map(({ email }: { email: string }) => email));
    }
    return emails;
  }

  it("returns only the fields of the file", async () => {
    const { data, error } = await exportUsers({ p_search: `zoe pena ${RUN_ID}` });
    expect(error).toBeNull();
    expect(data).toEqual([
      {
        first_name: "Zoë",
        last_name: `Peña ${RUN_ID}`,
        email: person.email,
        app_role: "standard",
        is_active: true,
        last_active_at: null,
        last_sign_in_at: expect.any(String),
        created_at: expect.any(String),
      },
    ]);
  });

  it.each([{}, { p_role: "admin" }, { p_status: "active" }, { p_status: "deactivated" }])(
    "matches every page of the list, in its order, with the filters %j",
    async (filters) => {
      const args = { p_search: crowd.overOnePage, ...filters };
      const { data, error } = await exportUsers(args);
      expect(error).toBeNull();
      const emails = data.map(({ email }: { email: string }) => email);
      expect(emails).toEqual(await everyPageOfTheList(args));
      if (!("p_role" in filters) && filters.p_status !== "deactivated") {
        expect(emails).toHaveLength(1_201);
      }
    },
  );

  it("finds one User by public ID, as the list does", async () => {
    const { data } = await service
      .from("profiles")
      .select("public_id")
      .eq("id", person.id)
      .single();
    const { data: users } = await exportUsers({ p_search: data?.public_id });
    expect(users).toMatchObject([{ email: person.email }]);
  });

  it.each([{ p_role: "owner" }, { p_status: "banned" }])("refuses the filter %j", async (args) => {
    const { data, error } = await exportUsers(args);
    expect(data).toBeNull();
    expect(error?.code).toBe("22023");
  });

  it("writes one Audit Log row, with the filters and the number of rows and no search text", async () => {
    const before = await auditRows();
    await exportUsers({ p_search: crowd.overOnePage, p_role: "admin", p_status: "active" });
    const added = (await auditRows()).slice(before.length);
    expect(added).toEqual([
      {
        action: "user.list_exported",
        entity_type: "user",
        entity_id: null,
        before_data: null,
        after_data: { app_role: "admin", status: "active", row_count: 300 },
      },
    ]);
  });

  it("returns as many rows as the limit, and refuses one more with no Audit Log row", async () => {
    const atTheLimit = await exportUsers({ p_search: crowd.atTheRowLimit });
    expect(atTheLimit.error).toBeNull();
    expect(atTheLimit.data).toHaveLength(MAX_ROWS);

    const before = await auditRows();
    insertCrowd(`${crowd.atTheRowLimit}-one-more`, 1);
    const { data, error } = await exportUsers({ p_search: crowd.atTheRowLimit });
    expect(error?.code).toBe(TOO_LARGE);
    expect(data).toBeNull();
    expect(await auditRows()).toEqual(before);
  });

  it("refuses few rows that take too many bytes, with no Audit Log row", async () => {
    const before = await auditRows();
    const { data, error } = await exportUsers({ p_search: crowd.overTheByteLimit });
    expect(error?.code).toBe(TOO_LARGE);
    expect(data).toBeNull();
    expect(await auditRows()).toEqual(before);

    const { data: some } = await exportUsers({
      p_search: crowd.overTheByteLimit,
      p_role: "standard",
    });
    expect(some).toHaveLength(7_500);
    expect(Buffer.byteLength(JSON.stringify(some))).toBeLessThan(MAX_BYTES);
  });
});
