/**
 * The admin notification switch saves, and only for admins.
 *
 * @priority P1 - the switch rendered as ON but every save failed (missing row)
 * @type Integration (real local Supabase, seeded users)
 * @gate process.env.SUPABASE_INTEGRATION === "1"
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const SUPABASE_URL = process.env.SUPABASE_URL ?? "http://127.0.0.1:54321";
const PUBLISHABLE_KEY =
  process.env.SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";
const KEY = "email_welcome_enabled";

async function signIn(email: string): Promise<SupabaseClient> {
  const client = createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await client.auth.signInWithPassword({ email, password: "Ab12345678." });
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
      signIn("admin@example.com"),
      signIn("member@example.com"),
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
