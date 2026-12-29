import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const SUPABASE_URL = suiteAddress("SUPABASE_URL");
const PASSWORD = "Password123!";

const newClient = (key: string | undefined) =>
  createClient(SUPABASE_URL, key ?? "", {
    auth: { persistSession: false, autoRefreshToken: false },
  });

describe.skipIf(!RUN)("sign-ins recorded by the database (integration)", () => {
  let service: SupabaseClient;
  let userId: string;
  const email = `sign-in-audit-${randomUUID()}@example.test`;

  const recordedLogins = async () => {
    const { data, error } = await service
      .from("audit_logs")
      .select("action, entity_type")
      .eq("user_id", userId)
      .eq("action", "login");
    expect(error).toBeNull();
    return data;
  };

  beforeAll(async () => {
    service = newClient(process.env.SUPABASE_SERVICE_ROLE_KEY);
    const { data, error } = await service.auth.admin.createUser({
      email,
      password: PASSWORD,
      email_confirm: true,
    });
    if (error || !data.user) throw new Error(`createUser failed: ${error?.message}`);
    userId = data.user.id;
  });

  afterAll(async () => {
    await deleteTestUser(service, userId);
  });

  it("writes one row per sign-in, and none for a refused password or a refresh", async () => {
    const client = newClient(process.env.SUPABASE_PUBLISHABLE_KEY);
    const refused = await client.auth.signInWithPassword({ email, password: `${PASSWORD}wrong` });
    expect(refused.error).not.toBeNull();
    expect(await recordedLogins()).toEqual([]);

    expect((await client.auth.signInWithPassword({ email, password: PASSWORD })).error).toBeNull();
    expect((await client.auth.refreshSession()).error).toBeNull();
    expect(await recordedLogins()).toEqual([{ action: "login", entity_type: "auth" }]);
  });
});
