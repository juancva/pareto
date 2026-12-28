import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const SUPABASE_URL = suiteAddress("SUPABASE_URL");
const PUBLISHABLE_KEY =
  process.env.SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";
const KEY = "email_welcome_enabled";

async function signIn(email: string): Promise<SupabaseClient> {
  const client = createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await client.auth.signInWithPassword({ email, password: "Password123!" });
  if (error) throw new Error(`sign in failed for ${email}: ${error.message}`);
  return client;
}

describe.skipIf(!RUN)("update_notification_flag (integration)", () => {
  let admin: SupabaseClient;
  let member: SupabaseClient;

  const save = (client: SupabaseClient, value: boolean) =>
    client.rpc("update_notification_flag", { p_key: KEY, p_value: value });

  beforeAll(async () => {
    [admin, member] = await Promise.all([
      signIn("admin@example.test"),
      signIn("member@example.test"),
    ]);
  });

  afterAll(async () => {
    await save(admin, true);
  });

  it("saves the welcome email switch and reads it back", async () => {
    expect((await save(admin, false)).error).toBeNull();

    const { data, error } = await admin.rpc("get_notification_flags");
    expect(error).toBeNull();
    expect(JSON.stringify(data)).toMatch(new RegExp(`${KEY}[^}]*false`));
  });

  it("rejects a non-admin", async () => {
    expect((await save(member, false)).error?.code).toBe("42501");
  });
});
