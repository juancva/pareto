import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { publicIdOf } from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const SUPABASE_URL = suiteAddress("SUPABASE_URL");
const PASSWORD = "Password123!";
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
      email: `concurrent-${label}-${RUN_ID}@example.test`,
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
        p_search: await publicIdOf(service, "profiles", target.userId),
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

      const changeRole = (p_new_role: string, p_expected_updated_at: string) =>
        first.client.rpc("update_user_app_role", {
          p_user_id: target.userId,
          p_new_role,
          p_expected_updated_at,
        });
      const promoted = await changeRole("admin", profile.data.updated_at);
      expect(promoted.data.updated_at).not.toBe(profile.data.updated_at);
      const demoted = await changeRole("standard", promoted.data.updated_at);

      expect((await save(first, profile.data.updated_at, {})).error?.code).toBe(CONFLICT);
      expect((await save(first, demoted.data.updated_at, {})).error).toBeNull();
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

    async function removeSetting() {
      const { error } = await service.from("app_settings").delete().eq("key", SETTING_KEY);
      expect(error).toBeNull();
    }

    it("refuses the second first save and keeps the first", async () => {
      await removeSetting();
      expect((await save(first, "from first")).error).toBeNull();
      expect((await save(second, "from second")).error?.code).toBe(CONFLICT);
      expect((await read(second))?.value).toBe("from first");
    });

    it("lets only one of two simultaneous first saves through", async () => {
      await removeSetting();
      const results = await Promise.all([save(first, "from first"), save(second, "from second")]);
      expect(results.map(({ error }) => error?.code ?? "saved").sort()).toEqual([
        CONFLICT,
        "saved",
      ]);
    });

    it("lets a deleted setting be written again from the form that shows no row", async () => {
      const seen = (await read(second))?.updated_at;
      const { error } = await service
        .from("app_settings")
        .update({ deleted_at: new Date().toISOString() })
        .eq("key", SETTING_KEY);
      expect(error).toBeNull();
      expect((await save(second, "old form", seen)).error?.code).toBe(CONFLICT);
      expect((await save(first, "again")).error).toBeNull();
      expect((await read(first))?.value).toBe("again");
    });
  });

  describe("legal page", () => {
    interface SavedPage {
      title: string;
      content_html: string;
      updated_at: string;
    }
    let original: SavedPage;

    async function read() {
      const { data, error } = await service
        .from("legal_pages")
        .select("title, content_html, updated_at")
        .eq("slug", "terms")
        .is("deleted_at", null)
        .maybeSingle<SavedPage>();
      if (error) throw new Error(`page lookup failed: ${error.message}`);
      return data;
    }

    const save = (admin: TestUser, text: string, expected?: string, title = "Terms of Service") =>
      service.rpc("upsert_legal_page", {
        p_slug: "terms",
        p_title: title,
        p_content_html: text,
        p_is_published: true,
        p_expected_updated_at: expected,
        p_actor_id: admin.userId,
      });

    async function removePage() {
      const { error } = await service.from("legal_pages").delete().eq("slug", "terms");
      expect(error).toBeNull();
    }

    beforeAll(async () => {
      const page = await read();
      if (!page) throw new Error("the seed has no terms page");
      original = page;
    });

    afterAll(async () => {
      const page = await read();
      const { error } = await save(first, original.content_html, page?.updated_at, original.title);
      if (error) throw new Error(`restore failed: ${error.message}`);
    });

    it.each([
      ["an old version", LONG_AGO],
      ["an editor that saw no page", undefined],
    ])("refuses a save based on %s", async (_case, expected) => {
      const before = await read();
      const { error } = await save(first, "<p>Overwritten</p>", expected);
      expect(error?.code).toBe(CONFLICT);
      expect(await read()).toEqual(before);
    });

    it("refuses the second first save and keeps the first", async () => {
      await removePage();
      expect((await save(first, "<p>From first</p>")).error).toBeNull();
      expect((await save(second, "<p>From second</p>")).error?.code).toBe(CONFLICT);
      expect((await read())?.content_html).toBe("<p>From first</p>");
    });

    it("lets only one of two simultaneous first saves through", async () => {
      await removePage();
      const results = await Promise.all([
        save(first, "<p>From first</p>"),
        save(second, "<p>From second</p>"),
      ]);
      expect(results.map(({ error }) => error?.code ?? "saved").sort()).toEqual([
        CONFLICT,
        "saved",
      ]);
    });

    it("lets a deleted page be written again from the empty editor", async () => {
      const seen = (await read())?.updated_at;
      const { error } = await service
        .from("legal_pages")
        .update({ deleted_at: new Date().toISOString() })
        .eq("slug", "terms");
      expect(error).toBeNull();
      expect((await save(second, "<p>Old editor</p>", seen)).error?.code).toBe(CONFLICT);
      expect((await save(first, "<p>Again</p>")).error).toBeNull();
      expect((await read())?.content_html).toBe("<p>Again</p>");
    });
  });
});
