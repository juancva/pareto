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
const OVER_ONE_PAGE = 1_201;
const DEACTIVATED = 7;

const crowd = {
  overOnePage: `over-one-page-${RUN_ID}`,
  atTheRowLimit: `at-the-row-limit-${RUN_ID}`,
  atTheByteLimit: `at-the-byte-limit-${RUN_ID}`,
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
    expect((await person.client.rpc("touch_user_activity")).error).toBeNull();
    insertCrowd(crowd.overOnePage, OVER_ONE_PAGE);
    insertCrowd(`${crowd.overOnePage}-deleted`, 1);
    insertCrowd(crowd.atTheRowLimit, MAX_ROWS);
    runSqlLocally(`
      begin;
      set local session_replication_role = replica;
      update public.profiles set is_active = false, deactivated_at = now()
      where email = '${crowd.overOnePage}-${DEACTIVATED}@example.test';
      update public.profiles set deleted_at = now()
      where email = '${crowd.overOnePage}-deleted-1@example.test';
      commit;
    `);
    insertCrowd(crowd.atTheByteLimit, 10_000, "repeat('😀', 100), repeat('😀', 50)");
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
      .eq("actor_id", admin.id)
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
    const [lastActiveAt, lastSignInAt, createdAt] = runSqlLocally(`
      select to_json(a.last_active_at) #>> '{}', to_json(u.last_sign_in_at) #>> '{}', to_json(p.created_at) #>> '{}'
      from public.profiles p
      join public.user_activity a on a.user_id = p.id
      join auth.users u on lower(u.email) = p.email
      where p.id = '${person.id}'
    `).split("|");
    expect(new Set([lastActiveAt, lastSignInAt, createdAt]).size).toBe(3);
    expect(data).toEqual([
      {
        first_name: "Zoë",
        last_name: `Peña ${RUN_ID}`,
        email: person.email,
        app_role: "standard",
        is_active: true,
        last_active_at: lastActiveAt,
        last_sign_in_at: lastSignInAt,
        created_at: createdAt,
      },
    ]);
  });

  it.each([
    { filters: {}, isMatch: () => true },
    { filters: { p_role: "admin" }, isMatch: (n: number) => n % 4 === 0 },
    { filters: { p_status: "active" }, isMatch: (n: number) => n !== DEACTIVATED },
    { filters: { p_status: "deactivated" }, isMatch: (n: number) => n === DEACTIVATED },
  ])(
    "returns the Users of the filters $filters, newest first, as every page of the list",
    async ({ filters, isMatch }) => {
      const args = { p_search: crowd.overOnePage, ...filters };
      const { data, error } = await exportUsers(args);
      expect(error).toBeNull();
      const emails = data.map(({ email }: { email: string }) => email);
      expect(emails).toEqual(
        Array.from({ length: OVER_ONE_PAGE }, (_, index) => index + 1)
          .filter(isMatch)
          .map((n) => `${crowd.overOnePage}-${n}@example.test`),
      );
      expect(emails).toEqual(await everyPageOfTheList(args));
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

  async function bytesOfTheExport(search: string): Promise<number> {
    const { data } = await admin.client.auth.getSession();
    const claims = Buffer.from(data.session!.access_token.split(".")[1]!, "base64url").toString();
    const answer = runSqlLocally(`
      begin;
      set local request.jwt.claims = '${claims}';
      select octet_length(public.export_admin_users('${search}')::text);
      rollback;
    `);
    return Number(/^\d+$/m.exec(answer)?.[0]);
  }

  function addBytesToTheNames(search: string, bytes: number) {
    runSqlLocally(`
      begin;
      set local session_replication_role = replica;
      with crowd as (
        select id, ${bytes} / count(*) over () as each,
               (row_number() over (order by id) <= ${bytes} % count(*) over ())::int as one_more
        from public.profiles where email like '${search}-%'
      )
      update public.profiles p
      set last_name = p.last_name || repeat('😀', (each / 4)::int) || repeat('x', (each % 4)::int + one_more)
      from crowd where crowd.id = p.id;
      commit;
    `);
  }

  it("returns as many bytes as the limit, and refuses one more with no Audit Log row", async () => {
    const search = crowd.atTheByteLimit;
    addBytesToTheNames(search, MAX_BYTES - (await bytesOfTheExport(search)));
    expect(await bytesOfTheExport(search)).toBe(MAX_BYTES);
    const atTheLimit = await exportUsers({ p_search: search });
    expect(atTheLimit.error).toBeNull();
    expect(atTheLimit.data).toHaveLength(10_000);

    const before = await auditRows();
    addBytesToTheNames(search, 1);
    const { data, error } = await exportUsers({ p_search: search });
    expect(error?.code).toBe(TOO_LARGE);
    expect(data).toBeNull();
    expect(await auditRows()).toEqual(before);
  });
});
