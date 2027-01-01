import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { createSignedInPerson, setProfile, type TestPerson } from "@/tests/utils/test-person";
import { runSqlLocally } from "@/tests/utils/run-sql";
import { serviceClient } from "@/tests/utils/suite-clients";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const TAG = randomUUID().slice(0, 8);
const START = Date.parse("2020-05-05T12:00:00Z") + Math.floor(Math.random() * 1e9) * 10;
const pairShares = (index: number) => new Date(START + Math.floor(index / 2) * 1_000).toISOString();

interface AuditPage {
  data: { id: string; entity_id: string; created_at: string }[];
  has_more: boolean;
  next_cursor: string | null;
  total_count: number | null;
}

describe.skipIf(!RUN)("search in the Audit Log (integration)", () => {
  const service = serviceClient();
  let admin: TestPerson;
  let author: TestPerson;
  let other: TestPerson;

  async function search(filters: Record<string, unknown>): Promise<AuditPage> {
    const { data, error } = await admin.client.rpc("get_admin_audit_logs", {
      p_page_size: 100,
      ...filters,
    });
    if (error) throw new Error(`${error.code} ${error.message}`);
    return data;
  }

  async function found(filters: Record<string, unknown>) {
    const page = await search(filters);
    expect(page.total_count).toBe(page.data.length);
    return page.data.map(({ entity_id }) => entity_id.replace(`${TAG}-`, "")).sort();
  }

  beforeAll(async () => {
    [admin, author, other] = await Promise.all([
      createSignedInPerson(service, "audit-reader"),
      createSignedInPerson(service, "audit-author"),
      createSignedInPerson(service, "audit-other"),
    ]);
    await setProfile(service, admin.id, { app_role: "admin" });
    await setProfile(service, author.id, { first_name: `Zoé${TAG}` });
    const rows = [
      { actor_id: author.id, action: `${TAG}.opened`, entity_type: "door" },
      { actor_id: other.id, action: `${TAG}.opened`, entity_type: `window${TAG}` },
      { actor_id: author.id, action: `${TAG}.closed`, entity_type: "door" },
      { actor_id: null, action: `${TAG}.closed`, entity_type: null },
      { actor_id: other.id, action: `${TAG}_50%`, entity_type: "door" },
    ];
    const { error } = await service.from("audit_logs").insert(
      rows.map((row, index) => ({
        ...row,
        entity_id: `${TAG}-${index}`,
        created_at: pairShares(index),
      })),
    );
    if (error) throw new Error(`audit fixture failed: ${error.message}`);
  });

  afterAll(async () => {
    for (const { id } of [admin, author, other]) await deleteTestUser(service, id);
  });

  it("finds a row by its action, its entity and who acted, with or without accents", async () => {
    expect(await found({ p_search: `${TAG}.opened` })).toEqual(["0", "1"]);
    expect(await found({ p_search: `WINDOW${TAG}` })).toEqual(["1"]);
    expect(await found({ p_search: `${TAG}-3` })).toEqual(["3"]);
    expect(await found({ p_search: `zoe${TAG}`, p_entity_type: "door" })).toEqual(["0", "2"]);
    expect(await found({ p_search: other.email, p_entity_type: "door" })).toEqual(["4"]);
  });

  it("finds an action by the words that the screen shows for it", async () => {
    expect(await found({ p_search: `${TAG} 50%` })).toEqual(["4"]);
  });

  it("reads the wildcards of a search as text", async () => {
    expect(await found({ p_search: `${TAG}_50%` })).toEqual(["4"]);
    expect(await found({ p_search: `${TAG}%closed` })).toEqual([]);
  });

  it("joins every filter with the search", async () => {
    const closed = { p_search: TAG, p_action: `${TAG}.closed` };
    expect(await found(closed)).toEqual(["2", "3"]);
    expect(await found({ ...closed, p_entity_type: "door" })).toEqual(["2"]);
    const between = { p_date_from: pairShares(2), p_date_to: pairShares(4) };
    expect(await found({ p_search: `${TAG}-`, ...between })).toEqual(["2", "3"]);
    expect(await found({ p_search: `nothing-${TAG}` })).toEqual([]);
  });

  it.each([{ p_search: `${TAG}-` }, { p_date_from: pairShares(0), p_date_to: pairShares(6) }])(
    "gives every row once, newest first, page after page",
    async (filters) => {
      const pages: AuditPage[] = [];
      let cursor: string | null = null;
      do {
        const page: AuditPage = await search({ ...filters, p_page_size: 2, p_cursor: cursor });
        pages.push(page);
        cursor = page.next_cursor;
      } while (cursor);

      expect(pages.map(({ data }) => data.length)).toEqual([2, 2, 1]);
      expect(pages.map(({ has_more }) => has_more)).toEqual([true, true, false]);
      expect(pages.map(({ total_count }) => total_count)).toEqual([5, null, null]);
      const rows = pages.flatMap(({ data }) => data);
      expect(rows).toEqual((await search(filters)).data);
      const keys = rows.map(({ created_at, id }) => `${created_at} ${id}`);
      expect(keys).toEqual([...new Set(keys)].sort().reverse());
    },
  );

  it("says there are no more when the last page is full", async () => {
    const page = await search({ p_search: `${TAG}-`, p_page_size: 5 });
    expect(page).toMatchObject({ has_more: false, next_cursor: null, total_count: 5 });
  });

  it("stops counting at 10,000 matches, so a wide search stays fast", async () => {
    const { data } = await admin.client.auth.getSession();
    const claims = Buffer.from(data.session!.access_token.split(".")[1]!, "base64url").toString();
    const count = `select public.get_admin_audit_logs(p_action => '${TAG}.many')->>'total_count'`;
    const counts = runSqlLocally(`
      \\set QUIET on
      begin;
      \\o /dev/null
      select set_config('request.jwt.claims', $claims$${claims}$claims$, true);
      insert into public.audit_logs (action) select '${TAG}.many' from generate_series(1, 10000);
      \\o
      select coalesce((${count}), 'none');
      insert into public.audit_logs (action) values ('${TAG}.many');
      select coalesce((${count}), 'none');
      rollback;
    `);
    expect(counts.split("\n")).toEqual(["10000", "none"]);
  });

  it("refuses a cursor it did not write", async () => {
    await expect(search({ p_cursor: "forged" })).rejects.toThrow("22023");
  });

  it("answers without filters, with at least one row a page", async () => {
    const page = await search({ p_page_size: 0 });
    expect(page.data).toHaveLength(1);
    expect(page.has_more).toBe(true);
    expect(page.total_count).toBeTypeOf("number");
  });
});
