// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const SUPABASE_URL = suiteAddress("SUPABASE_URL");
const SETTING_KEY = `audited_${Date.now()}${Math.random().toString(36).slice(2, 8)}`;
const FLAG_KEY = "email_welcome_enabled";
const LONG_AGO = "2001-01-01T00:00:00Z";

const newClient = (key: string | undefined) =>
  createClient(SUPABASE_URL, key || "unset", {
    auth: { persistSession: false, autoRefreshToken: false },
  });

describe.skipIf(!RUN)("setting changes record themselves (integration)", () => {
  const service = newClient(process.env.SUPABASE_SERVICE_ROLE_KEY);
  let admin: SupabaseClient;
  let member: SupabaseClient;
  let adminId: string;

  async function signIn(email: string) {
    const client = newClient(process.env.SUPABASE_PUBLISHABLE_KEY);
    const { data, error } = await client.auth.signInWithPassword({
      email,
      password: "Ab12345678.",
    });
    if (error) throw new Error(`sign in failed for ${email}: ${error.message}`);
    return { client, userId: data.user.id };
  }

  async function auditRows(entityId: string) {
    const { data, error } = await service
      .from("audit_logs")
      .select("id, user_id, action, entity_type, entity_id, before_data, after_data")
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

  const saveSetting = (client: SupabaseClient, args: Record<string, unknown> = {}) =>
    client.rpc("upsert_app_setting", { p_key: SETTING_KEY, p_value: "Acme", ...args });
  const saveFlag = (client: SupabaseClient, key = FLAG_KEY) =>
    client.rpc("update_notification_flag", { p_key: key, p_value: true });

  beforeAll(async () => {
    const [signedAdmin, signedMember] = await Promise.all([
      signIn("admin@example.com"),
      signIn("member@example.com"),
    ]);
    admin = signedAdmin.client;
    adminId = signedAdmin.userId;
    member = signedMember.client;
  });

  afterAll(async () => {
    await service.from("app_settings").delete().eq("key", SETTING_KEY);
  });

  it("leaves one row when an admin saves a setting without the Server Action", async () => {
    const added = await rowsAddedBy(SETTING_KEY, async () => {
      expect((await saveSetting(admin, { p_is_public: true })).error).toBeNull();
    });
    expect(added).toEqual([
      {
        id: expect.any(String),
        user_id: adminId,
        action: "setting.updated",
        entity_type: "setting",
        entity_id: SETTING_KEY,
        before_data: null,
        after_data: { value: "Acme", isPublic: true },
      },
    ]);
  });

  it("leaves no row when the save of a setting is refused", async () => {
    const { data: saved } = await service
      .from("app_settings")
      .select("updated_at")
      .eq("key", SETTING_KEY)
      .single();
    const added = await rowsAddedBy(SETTING_KEY, async () => {
      const seen = { p_expected_updated_at: saved?.updated_at };
      expect((await saveSetting(admin, seen)).error).toBeNull();
    });
    expect(added).toHaveLength(1);

    const addedByRefusals = await rowsAddedBy(SETTING_KEY, async () => {
      expect((await saveSetting(member)).error?.code).toBe("42501");
      expect((await saveSetting(admin, { p_value: 1 })).error?.code).toBe("22023");
      expect((await saveSetting(admin, { p_expected_updated_at: LONG_AGO })).error?.code).toBe(
        "40001",
      );
      expect((await saveSetting(admin)).error?.code).toBe("40001");
    });
    expect(addedByRefusals).toEqual([]);
  });

  it(
    "tells open pages that a setting was created, without naming it",
    { timeout: 30_000 },
    async () => {
      const key = `broadcast_${SETTING_KEY}`;
      const listening: string[] = [];
      const received: { payload: { updated_at?: string } }[] = [];
      const channel = admin
        .channel("app-settings-updates", {
          config: { private: true, broadcast: { replication_ready: true } },
        })
        .on("system", {}, ({ status }) => listening.push(status))
        .on("broadcast", { event: "settings_changed" }, ({ payload }) => received.push({ payload }))
        .subscribe();

      try {
        await vi.waitFor(() => expect(listening).toContain("ok"), { timeout: 15_000 });
        expect((await saveSetting(admin, { p_key: key })).error).toBeNull();
        const { data: created } = await service
          .from("app_settings")
          .select("updated_at")
          .eq("key", key)
          .single();
        expect(created).not.toBeNull();
        const createdAt = Date.parse(created?.updated_at);

        const aboutTheNewSetting = await vi.waitFor(
          () => {
            const messages = received.filter(
              ({ payload }) => Date.parse(payload.updated_at ?? "") === createdAt,
            );
            expect(messages).toHaveLength(1);
            return messages;
          },
          { timeout: 10_000 },
        );
        expect(JSON.stringify(aboutTheNewSetting)).not.toContain(key);
        expect(aboutTheNewSetting[0]?.payload).not.toHaveProperty("key");
      } finally {
        await admin.removeChannel(channel);
        await service.from("app_settings").delete().eq("key", key);
      }
    },
  );

  it("leaves one row when an admin switches a notification flag", async () => {
    const added = await rowsAddedBy(FLAG_KEY, async () => {
      expect((await saveFlag(admin)).error).toBeNull();
    });
    expect(added).toEqual([
      {
        id: expect.any(String),
        user_id: adminId,
        action: "setting.updated",
        entity_type: "setting",
        entity_id: FLAG_KEY,
        before_data: null,
        after_data: { value: true },
      },
    ]);
  });

  it("leaves no row when the switch of a flag is refused", async () => {
    const added = await rowsAddedBy(FLAG_KEY, async () => {
      expect((await saveFlag(member)).error?.code).toBe("42501");
    });
    expect(added).toEqual([]);

    const unknownFlag = `unknown_${SETTING_KEY}`;
    const addedForUnknown = await rowsAddedBy(unknownFlag, async () => {
      expect((await saveFlag(admin, unknownFlag)).error?.code).toBe("22023");
    });
    expect(addedForUnknown).toEqual([]);
  });
});
