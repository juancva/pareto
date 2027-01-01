import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { serviceClient, visitorClient } from "@/tests/utils/suite-clients";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const SETTING_KEY = `audited_${Date.now()}${Math.random().toString(36).slice(2, 8)}`;
const LONG_AGO = "2001-01-01T00:00:00Z";

describe.skipIf(!RUN)("setting changes record themselves (integration)", () => {
  const service = serviceClient();
  let admin: SupabaseClient;
  let member: SupabaseClient;
  let adminId: string;

  async function signIn(email: string) {
    const client = visitorClient();
    const { data, error } = await client.auth.signInWithPassword({
      email,
      password: "Password123!",
    });
    if (error) throw new Error(`sign in failed for ${email}: ${error.message}`);
    return { client, userId: data.user.id };
  }

  async function auditRows(entityId: string) {
    const { data, error } = await service
      .from("audit_logs")
      .select("id, actor_id, action, entity_type, entity_id, before_data, after_data")
      .eq("entity_type", "setting")
      .eq("entity_id", entityId);
    if (error) throw new Error(`audit lookup failed: ${error.message}`);
    return data;
  }

  async function rowsAddedBy(entityId: string, change: () => Promise<void>) {
    const before = new Set((await auditRows(entityId)).map(({ id }) => id));
    await change();
    return (await auditRows(entityId)).filter(({ id }) => !before.has(id));
  }

  async function versionOf(key: string) {
    const { data, error } = await service
      .from("app_settings")
      .select("updated_at")
      .eq("key", key)
      .single();
    if (error) throw new Error(`setting lookup failed: ${error.message}`);
    return data.updated_at;
  }

  const saveSetting = async (client: SupabaseClient, args: Record<string, unknown> = {}) =>
    client.rpc("update_app_setting", {
      p_key: SETTING_KEY,
      p_value: "Acme",
      p_expected_updated_at: await versionOf(SETTING_KEY),
      ...args,
    });

  beforeAll(async () => {
    const [signedAdmin, signedMember] = await Promise.all([
      signIn("admin@example.test"),
      signIn("member@example.test"),
    ]);
    admin = signedAdmin.client;
    adminId = signedAdmin.userId;
    member = signedMember.client;
    const { error } = await service
      .from("app_settings")
      .insert({ key: SETTING_KEY, value: "Original", is_public: true });
    if (error) throw new Error(`setting fixture failed: ${error.message}`);
  });

  afterAll(async () => {
    await service.from("app_settings").delete().eq("key", SETTING_KEY);
  });

  it("leaves one row, with both values, when an admin saves without the Server Action", async () => {
    const added = await rowsAddedBy(SETTING_KEY, async () => {
      expect((await saveSetting(admin)).error).toBeNull();
    });
    expect(added).toEqual([
      {
        id: expect.any(String),
        actor_id: adminId,
        action: "setting.updated",
        entity_type: "setting",
        entity_id: SETTING_KEY,
        before_data: { value: "Original" },
        after_data: { value: "Acme" },
      },
    ]);
  });

  it("returns the saved setting as the next read shows it", async () => {
    const { data: saved, error } = await saveSetting(admin, { p_value: "Globex" });
    expect(error).toBeNull();
    const { data: read } = await admin.rpc("get_app_settings").eq("key", SETTING_KEY);
    expect(saved).toEqual([expect.objectContaining({ key: SETTING_KEY, value: "Globex" })]);
    expect(saved).toEqual(read);
  });

  it("changes nothing and leaves no row when the save is refused", async () => {
    const before = await versionOf(SETTING_KEY);
    const added = await rowsAddedBy(SETTING_KEY, async () => {
      expect((await saveSetting(member)).error?.code).toBe("42501");
      for (const value of [1, true, null, { text: "Acme" }]) {
        expect((await saveSetting(admin, { p_value: value })).error?.code).toBe("22023");
      }
      expect((await saveSetting(admin, { p_expected_updated_at: LONG_AGO })).error?.code).toBe(
        "40001",
      );
    });
    expect(added).toEqual([]);
    expect(await versionOf(SETTING_KEY)).toBe(before);
  });

  it("takes no fraction or text for a whole number", async () => {
    const key = `${SETTING_KEY}_limit`;
    const limit = { key, value: 5, value_type: "integer" };
    expect((await service.from("app_settings").insert(limit)).error).toBeNull();
    try {
      const save = async (p_value: unknown) =>
        saveSetting(admin, { p_key: key, p_value, p_expected_updated_at: await versionOf(key) });
      for (const value of [1.5, "5", true]) expect((await save(value)).error?.code).toBe("22023");
      expect((await save(-6)).error).toBeNull();
    } finally {
      await service.from("app_settings").delete().eq("key", key);
    }
  });

  it("turns an email off while its setting says so", async () => {
    const key = `${SETTING_KEY}_switch`;
    const readFlag = () => service.rpc("get_notification_flag", { p_key: key });
    const isOn = async () => (await readFlag()).data;
    const setting = { key, value: true, value_type: "boolean" };
    expect((await service.from("app_settings").insert(setting)).error).toBeNull();
    try {
      expect(await isOn()).toBe(true);
      const p_expected_updated_at = await versionOf(key);
      const saved = await saveSetting(admin, { p_key: key, p_value: false, p_expected_updated_at });
      expect(saved.error).toBeNull();
      expect(await isOn()).toBe(false);
    } finally {
      await service.from("app_settings").delete().eq("key", key);
    }
    expect((await readFlag()).error?.code).toBe("P0002");
  });

  it("creates no setting that a migration did not create", async () => {
    const { error } = await saveSetting(admin, { p_key: `new_${SETTING_KEY}` });
    expect(error?.code).toBe("P0002");
  });

  it(
    "tells open pages that a public setting changed, without naming it",
    { timeout: 30_000 },
    async () => {
      const listening: string[] = [];
      const received: unknown[] = [];
      const channel = admin
        .channel("public", { config: { private: true, broadcast: { replication_ready: true } } })
        .on("system", {}, ({ status }) => listening.push(status))
        .on("broadcast", { event: "table_changed" }, ({ payload }) => received.push(payload))
        .subscribe();

      try {
        await vi.waitFor(() => expect(listening).toContain("ok"), { timeout: 15_000 });
        expect((await saveSetting(admin)).error).toBeNull();
        await vi.waitFor(
          () => expect(received).toEqual([{ table: "app_settings", id: expect.any(String) }]),
          { timeout: 10_000 },
        );
      } finally {
        await admin.removeChannel(channel);
      }
    },
  );
});
