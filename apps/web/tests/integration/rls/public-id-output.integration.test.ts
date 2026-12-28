// @vitest-environment node
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { runSqlLocally } from "@/tests/utils/run-sql";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const newClient = () =>
  createClient(suiteAddress("SUPABASE_URL"), process.env.SUPABASE_PUBLISHABLE_KEY || "unset", {
    auth: { persistSession: false, autoRefreshToken: false },
  });

const chooseOutput = (output: string) =>
  runSqlLocally(`select identity_private.set_public_id_output('${output}')`);

describe.skipIf(!RUN)("who chooses how public IDs are written (integration)", () => {
  const visitor = newClient();
  let admin: SupabaseClient;

  const outputOf = async (client: SupabaseClient) => {
    const { data, error } = await client.rpc("get_public_app_settings");
    if (error) throw new Error(`reading the settings failed: ${error.message}`);
    return data.find(({ key }: { key: string }) => key === "public_id_output")?.value;
  };

  beforeAll(async () => {
    admin = newClient();
    const { error } = await admin.auth.signInWithPassword({
      email: "admin@example.test",
      password: "Password123!",
    });
    if (error) throw new Error(`sign in failed: ${error.message}`);
  });

  afterEach(() => {
    runSqlLocally("delete from public.app_settings where key like 'public\\_id\\_%'");
  });

  it("follows the operator in both directions, for a visitor and for an App Admin", async () => {
    expect(await outputOf(visitor)).toBeUndefined();
    for (const output of ["uuid", "prefixed_uuid", "uuid"]) {
      chooseOutput(output);
      expect(await outputOf(visitor)).toBe(output);
      expect(await outputOf(admin)).toBe(output);
    }
  });

  it("refuses a format it does not know and keeps the one in use", async () => {
    chooseOutput("uuid");
    expect(() => chooseOutput("short")).toThrow(/public ID output/);
    expect(await outputOf(visitor)).toBe("uuid");
  });

  it.each(["public_id_output", "public_id_generation"])(
    "lets no App Admin change %s, although they change the other settings",
    async (key) => {
      const save = (p_key: string) =>
        admin.rpc("upsert_app_setting", { p_key, p_value: "uuid", p_is_public: true });
      const refused = await save(key);
      expect(refused.error?.code).toBe("42501");
      expect(await outputOf(visitor)).toBeUndefined();

      const other = `beside_${key}`;
      expect((await save(other)).error).toBeNull();
      runSqlLocally(`delete from public.app_settings where key = '${other}'`);
    },
  );
});
