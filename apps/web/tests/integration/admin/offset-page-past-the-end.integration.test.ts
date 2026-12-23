import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const SUPABASE_URL = suiteAddress("SUPABASE_URL");
const PASSWORD = "Ab12345678.";
const RUN_ID = `${Date.now()}${Math.random().toString(36).slice(2, 8)}`;
const LARGEST_INTEGER = 2_147_483_647;
const ADMIN_EMAIL = `past-end-${RUN_ID}-a@example.com`;
const EMAILS = [
  ADMIN_EMAIL,
  `past-end-${RUN_ID}-b@example.com`,
  `past-end-${RUN_ID}-c@example.com`,
];

interface Page {
  data: { email: string }[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

const newClient = (key: string | undefined) =>
  createClient(SUPABASE_URL, key || "unset", {
    auth: { persistSession: false, autoRefreshToken: false },
  });

describe.skipIf(!RUN)("offset pages past the end (integration)", () => {
  const service = newClient(process.env.SUPABASE_SERVICE_ROLE_KEY);
  const caller: SupabaseClient = newClient(process.env.SUPABASE_PUBLISHABLE_KEY);
  const userIds: string[] = [];
  let orgId: string;

  beforeAll(async () => {
    for (const email of EMAILS) {
      const { data, error } = await service.auth.admin.createUser({
        email,
        password: PASSWORD,
        email_confirm: true,
      });
      if (error || !data.user) throw new Error(`createUser failed: ${error?.message}`);
      userIds.push(data.user.id);
    }
    const { data, error } = await service
      .from("profiles")
      .select("organization_id")
      .eq("id", userIds[0])
      .single();
    if (error) throw new Error(`organization lookup failed: ${error.message}`);
    orgId = data.organization_id;

    const { error: joinError } = await service
      .from("profiles")
      .update({ organization_id: orgId })
      .in("id", userIds);
    if (joinError) throw new Error(`profile fixture failed: ${joinError.message}`);
    const { error: adminError } = await service
      .from("profiles")
      .update({ app_role: "admin" })
      .eq("id", userIds[0]);
    if (adminError) throw new Error(`admin fixture failed: ${adminError.message}`);

    const { error: signInError } = await caller.auth.signInWithPassword({
      email: ADMIN_EMAIL,
      password: PASSWORD,
    });
    if (signInError) throw new Error(`sign-in failed: ${signInError.message}`);
  });

  afterAll(async () => {
    for (const id of userIds) await deleteTestUser(service, id);
  });

  const lists = {
    get_admin_users: (page: number, search = RUN_ID) =>
      caller.rpc("get_admin_users", {
        p_page: page,
        p_page_size: 2,
        p_search: search,
        p_sort_by: "email",
        p_sort_dir: "asc",
      }),
    get_organization_members: (page: number, search = RUN_ID) =>
      caller.rpc("get_organization_members", {
        p_org_id: orgId,
        p_page: page,
        p_page_size: 2,
        p_search: search,
      }),
  };

  it("searches members for a full-width percent sign, not for everyone", async () => {
    const { data, error } = await lists.get_organization_members(1, "％");
    expect(error).toBeNull();
    expect(data).toMatchObject({ data: [], total: 0 });
  });

  it("finds a user by an id pasted with spaces around it", async () => {
    const { data, error } = await lists.get_admin_users(1, ` ${userIds[1]} `);
    expect(error).toBeNull();
    expect(data).toMatchObject({ data: [{ email: EMAILS[1] }], total: 1 });
  });

  describe.each(Object.entries(lists))("%s", (_name, list) => {
    async function load(page: number, search?: string) {
      const { data, error } = await list(page, search);
      expect(error).toBeNull();
      const { data: rows, ...envelope } = data as Page;
      return { emails: rows.map((row) => row.email), ...envelope };
    }

    it("returns the pages that exist", async () => {
      expect(await load(1)).toEqual({
        emails: EMAILS.slice(0, 2),
        total: 3,
        page: 1,
        page_size: 2,
        total_pages: 2,
      });
    });

    it.each([3, LARGEST_INTEGER])("returns the last page for page %i", async (page) => {
      expect(await load(page)).toEqual({
        emails: EMAILS.slice(2),
        total: 3,
        page: 2,
        page_size: 2,
        total_pages: 2,
      });
    });

    it("finds a name with accents when the search has none, and the opposite", async () => {
      const { error } = await service
        .from("profiles")
        .update({ first_name: `Zoé${RUN_ID}`, last_name: `Pena${RUN_ID}` })
        .eq("id", userIds[1]);
      expect(error).toBeNull();
      for (const search of [`zoe${RUN_ID}`, `PEÑA${RUN_ID}`]) {
        expect((await load(1, search)).emails).toEqual([EMAILS[1]]);
      }
    });

    it("returns one empty page when nothing matches", async () => {
      expect(await load(4, `${RUN_ID}-nobody`)).toEqual({
        emails: [],
        total: 0,
        page: 1,
        page_size: 2,
        total_pages: 1,
      });
    });
  });
});
