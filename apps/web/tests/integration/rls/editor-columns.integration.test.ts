import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const PASSWORD = "Password123!";
const DENIED = "42501";
const EDITOR_COLUMNS = ["created_by", "updated_by", "deleted_by"];

const newClient = (key: string | undefined) =>
  createClient(suiteAddress("SUPABASE_URL"), key || "unset", {
    auth: { persistSession: false, autoRefreshToken: false },
  });

describe.skipIf(!RUN)("who edited the settings and legal pages (integration)", () => {
  const service = newClient(process.env.SUPABASE_SERVICE_ROLE_KEY);
  const visitor = newClient(process.env.SUPABASE_PUBLISHABLE_KEY);
  const userIds: string[] = [];
  let standard: SupabaseClient;
  let admin: SupabaseClient;

  async function signUp() {
    const client = newClient(process.env.SUPABASE_PUBLISHABLE_KEY);
    const { data, error } = await client.auth.signUp({
      email: `editor-columns-${randomUUID()}@example.test`,
      password: PASSWORD,
    });
    if (error || !data.user) throw new Error(`signUp failed: ${error?.message}`);
    userIds.push(data.user.id);
    return { client, id: data.user.id };
  }

  beforeAll(async () => {
    standard = (await signUp()).client;
    const promoted = await signUp();
    admin = promoted.client;
    const { error } = await service
      .from("profiles")
      .update({ app_role: "admin" })
      .eq("id", promoted.id);
    if (error) throw new Error(`admin fixture failed: ${error.message}`);
  });

  afterAll(async () => {
    for (const id of userIds) await deleteTestUser(service, id);
  });

  it.each(["app_settings", "legal_pages"])(
    "refuses the editor columns of %s to a visitor and a standard user",
    async (table) => {
      for (const client of [visitor, standard]) {
        for (const column of [...EDITOR_COLUMNS, "*"]) {
          expect((await client.from(table).select(column)).error?.code, column).toBe(DENIED);
        }
        expect(
          (await client.from(table).select("id").eq("updated_by", userIds[0])).error?.code,
        ).toBe(DENIED);
        expect((await client.from(table).select("id, updated_at")).error).toBeNull();
      }
    },
  );

  it("keeps the public settings and legal pages readable", async () => {
    for (const client of [visitor, standard, admin]) {
      const settings = await client.rpc("get_public_app_settings");
      expect(settings.error).toBeNull();
      expect(settings.data.map(({ key }: { key: string }) => key)).toContain("app_name");
      const terms = await client.rpc("get_legal_page", { p_slug: "terms" });
      expect(terms.error).toBeNull();
      expect(terms.data).toMatchObject({ slug: "terms", version: expect.any(Number) });
    }
    expect((await standard.rpc("get_app_settings")).error).toBeNull();
  });

  it("never gives a private or deleted setting as a public one", async () => {
    const setting = (name: string, changes: object) => ({
      key: `${name}_${randomUUID().replaceAll("-", "_")}`,
      value: "secret",
      value_type: "string",
      ...changes,
    });
    const hidden = [
      setting("private", { is_public: false }),
      setting("deleted", { is_public: true, deleted_at: new Date().toISOString() }),
    ];
    const shown = setting("public", { is_public: true });
    const keys = [...hidden, shown].map(({ key }) => key);
    for (const row of [...hidden, shown]) {
      expect((await service.from("app_settings").insert(row)).error).toBeNull();
    }
    try {
      for (const client of [visitor, standard, admin]) {
        const { data, error } = await client.rpc("get_public_app_settings");
        expect(error).toBeNull();
        const returned = data.map(({ key }: { key: string }) => key);
        expect(returned.filter((key: string) => keys.includes(key))).toEqual([shown.key]);
      }
    } finally {
      expect((await service.from("app_settings").delete().in("key", keys)).error).toBeNull();
    }
  });

  it("still tells an admin who edited a legal page", async () => {
    const { data, error } = await admin.rpc("get_all_legal_pages");
    expect(error).toBeNull();
    expect(data[0]).toHaveProperty("updated_by");
    expect((await admin.rpc("get_app_settings")).error).toBeNull();
  });
});
