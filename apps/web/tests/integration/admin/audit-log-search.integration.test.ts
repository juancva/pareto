// @vitest-environment node

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { publicIdOf } from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { createSignedInPerson, type TestPerson } from "@/tests/utils/test-person";
import { suiteAddress } from "../../utils/suite-address";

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
  const service = createClient(
    suiteAddress("SUPABASE_URL"),
    process.env.SUPABASE_SERVICE_ROLE_KEY || "unset",
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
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
    await service.from("profiles").update({ app_role: "admin" }).eq("id", admin.id);
    await service
      .from("profiles")
      .update({ first_name: `Zoé${TAG}` })
      .eq("id", author.id);
    const rows = [
      { user_id: author.id, action: `${TAG}.opened`, entity_type: "door" },
      { user_id: other.id, action: `${TAG}.opened`, entity_type: `window${TAG}` },
      { user_id: author.id, action: `${TAG}.closed`, entity_type: "door" },
      { user_id: null, action: `${TAG}.closed`, entity_type: null },
      { user_id: other.id, action: `${TAG}_50%`, entity_type: "door" },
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

  it("finds who acted only by their complete public ID", async () => {
    const authorId = await publicIdOf(service, "profiles", author.id);
    expect(await found({ p_search: ` ${authorId} `, p_entity_type: "door" })).toEqual(["0", "2"]);
    expect(await found({ p_search: authorId.slice(0, -1), p_entity_type: "door" })).toEqual([]);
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
