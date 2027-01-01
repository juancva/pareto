import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { serviceClient, visitorClient } from "@/tests/utils/suite-clients";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const PASSWORD = "Password123!";

describe.skipIf(!RUN)("sign-ins recorded by the database (integration)", () => {
  const service = serviceClient();
  let userId: string;
  const email = `sign-in-audit-${randomUUID()}@example.test`;

  const recordedLogins = async () => {
    const { data, error } = await service
      .from("audit_logs")
      .select("action, entity_type")
      .eq("actor_id", userId)
      .eq("action", "user.logged_in");
    expect(error).toBeNull();
    return data;
  };

  beforeAll(async () => {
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
    const client = visitorClient();
    const refused = await client.auth.signInWithPassword({ email, password: `${PASSWORD}wrong` });
    expect(refused.error).not.toBeNull();
    expect(await recordedLogins()).toEqual([]);

    expect((await client.auth.signInWithPassword({ email, password: PASSWORD })).error).toBeNull();
    expect((await client.auth.refreshSession()).error).toBeNull();
    expect(await recordedLogins()).toEqual([{ action: "user.logged_in", entity_type: "user" }]);
  });
});
