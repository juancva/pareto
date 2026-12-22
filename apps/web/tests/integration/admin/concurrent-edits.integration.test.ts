import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const SUPABASE_URL = suiteAddress("SUPABASE_URL");
const PASSWORD = "Ab12345678.";
const RUN_ID = `${Date.now()}${Math.random().toString(36).slice(2, 8)}`;
const SETTING_KEY = `concurrent_${RUN_ID}`;
const CONFLICT = "40001";
const LONG_AGO = "2001-01-01T00:00:00Z";

interface TestUser {
  client: SupabaseClient;
  userId: string;
}

const newClient = (key: string | undefined) =>
  createClient(SUPABASE_URL, key || "unset", {
    auth: { persistSession: false, autoRefreshToken: false },
  });

describe.skipIf(!RUN)("two admins edit the same thing (integration)", () => {
  const service = newClient(process.env.SUPABASE_SERVICE_ROLE_KEY);
  const created: TestUser[] = [];
  let first: TestUser;
  let second: TestUser;
  let target: TestUser;

  async function createTestUser(label: string, appRole: "admin" | "standard"): Promise<TestUser> {
    const client = newClient(process.env.SUPABASE_PUBLISHABLE_KEY);
    const { data, error } = await client.auth.signUp({
      email: `concurrent-${label}-${RUN_ID}@example.com`,
      password: PASSWORD,
    });
    if (error || !data.user) throw new Error(`signUp failed for ${label}: ${error?.message}`);
    const user = { client, userId: data.user.id };
    created.push(user);
    const { error: roleError } = await service
      .from("profiles")
      .update({ app_role: appRole })
      .eq("id", user.userId);
    if (roleError) throw new Error(`role fixture failed: ${roleError.message}`);
    return user;
  }

  beforeAll(async () => {
    first = await createTestUser("first", "admin");
    second = await createTestUser("second", "admin");
    target = await createTestUser("target", "standard");
  });

  afterAll(async () => {
    await service.from("app_settings").delete().eq("key", SETTING_KEY);
    for (const user of created) await deleteTestUser(service, user.userId);
  });

  describe("user profile", () => {
    async function openEditForm(admin: TestUser) {
      const { data, error } = await admin.client.rpc("get_admin_users", {
        p_search: target.userId,
      });
      if (error) throw new Error(`user lookup failed: ${error.message}`);
      return (data as { data: { updated_at: string }[] }).data[0]?.updated_at;
    }

    const save = (admin: TestUser, expected: string | undefined, fields: Record<string, unknown>) =>
      admin.client.rpc("admin_update_user_profile", {
        p_user_id: target.userId,
        p_expected_updated_at: expected,
        ...fields,
      });

    async function savedNames() {
      const { data } = await service
        .from("profiles")
        .select("first_name, last_name")
        .eq("id", target.userId)
        .single();
      return data;
    }

    it("refuses the second save and keeps the first", async () => {
      const seenByFirst = await openEditForm(first);
      const seenBySecond = await openEditForm(second);

      const names = { p_first_name: "Ada", p_last_name: "Lovelace" };
      expect((await save(first, seenByFirst, names)).error).toBeNull();

      const refused = await save(second, seenBySecond, { p_last_name: "Byron" });
      expect(refused.error?.code).toBe(CONFLICT);
      expect(await savedNames()).toEqual({ first_name: "Ada", last_name: "Lovelace" });
    });

    it("returns the version that the next save needs, also after a role change", async () => {
      const profile = await save(first, await openEditForm(first), { p_last_name: "King" });
      expect(profile.data.updated_at).toBe(await openEditForm(first));

      const role = await first.client.rpc("update_user_app_role", {
        p_user_id: target.userId,
        p_new_role: "standard",
      });
      expect(role.data.updated_at).not.toBe(profile.data.updated_at);

      expect((await save(first, profile.data.updated_at, {})).error?.code).toBe(CONFLICT);
      expect((await save(first, role.data.updated_at, {})).error).toBeNull();
    });

    it("refuses a role change based on an old version", async () => {
      const seen = await openEditForm(second);
      expect((await save(first, seen, { p_last_name: "Noether" })).error).toBeNull();

      const { error } = await second.client.rpc("update_user_app_role", {
        p_user_id: target.userId,
        p_new_role: "admin",
        p_expected_updated_at: seen,
      });
      expect(error?.code).toBe(CONFLICT);
      const { data } = await service
        .from("profiles")
        .select("app_role")
        .eq("id", target.userId)
        .single();
      expect(data).toEqual({ app_role: "standard" });
    });

    it("lets only one of two simultaneous saves through", async () => {
      const seen = await openEditForm(first);
      const results = await Promise.all([
        save(first, seen, { p_first_name: "From first" }),
        save(second, seen, { p_first_name: "From second" }),
      ]);
      expect(results.map(({ error }) => error?.code ?? "saved").sort()).toEqual([
        CONFLICT,
        "saved",
      ]);
    });
  });

  describe("app setting", () => {
    const save = (admin: TestUser, value: string, expected?: string) =>
      admin.client.rpc("upsert_app_setting", {
        p_key: SETTING_KEY,
        p_value: value,
        p_expected_updated_at: expected,
      });

    async function read(admin: TestUser) {
      const { data, error } = await admin.client.rpc("get_app_settings");
      if (error) throw new Error(`settings lookup failed: ${error.message}`);
      return (data as { key: string; value: string; updated_at: string }[]).find(
        (setting) => setting.key === SETTING_KEY,
      );
    }

    it("refuses the second save and keeps the first", async () => {
      expect((await save(first, "original")).error).toBeNull();
      const seen = (await read(second))?.updated_at;
      expect(seen).toEqual(expect.any(String));

      expect((await save(first, "from first", seen)).error).toBeNull();
      expect((await save(second, "from second", seen)).error?.code).toBe(CONFLICT);
      expect((await read(second))?.value).toBe("from first");
    });
  });

  describe("legal page", () => {
    it("refuses a save based on an old version", async () => {
      const read = () =>
        service.from("legal_pages").select("content_html, updated_at").eq("slug", "terms").single();
      const before = await read();
      const { error } = await service.rpc("upsert_legal_page", {
        p_slug: "terms",
        p_title: "Overwritten",
        p_content_html: "<p>Overwritten</p>",
        p_is_published: true,
        p_expected_updated_at: LONG_AGO,
        p_actor_id: first.userId,
      });
      expect(error?.code).toBe(CONFLICT);
      expect((await read()).data).toEqual(before.data);
    });
  });
});
