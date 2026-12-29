import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { runSqlLocally } from "@/tests/utils/run-sql";
import { serviceClient } from "../../utils/suite-clients";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

describe.skipIf(!RUN)("welcome email idempotency (integration)", () => {
  const admin = serviceClient();
  let userId: string;
  const email = `welcome-${RUN_ID}@example.test`;

  beforeAll(async () => {
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password: "Password123!",
      email_confirm: true,
    });
    if (error || !data.user) {
      throw new Error(`createUser failed: ${error?.message ?? "no user returned"}`);
    }
    userId = data.user.id;
  });

  afterAll(async () => {
    await deleteTestUser(admin, userId);
  });

  it("has_welcome_email is false before any welcome log", async () => {
    const { data, error } = await admin.rpc("has_welcome_email", { p_user_id: userId });
    expect(error).toBeNull();
    expect(data).toBe(false);
  });

  it("logs the first welcome email without moving the version that an open form holds", async () => {
    const version = async () =>
      (await admin.from("profiles").select("updated_at").eq("id", userId).single()).data;
    const versionBefore = await version();
    const { error: logError } = await admin.rpc("log_email", {
      p_to_email: email,
      p_subject: "Welcome",
      p_template: "welcome",
      p_user_id: userId,
    });
    expect(logError).toBeNull();
    expect(versionBefore).not.toBeNull();
    expect(await version()).toEqual(versionBefore);

    const { data: has, error } = await admin.rpc("has_welcome_email", { p_user_id: userId });
    expect(error).toBeNull();
    expect(has).toBe(true);
  });

  it("still remembers the welcome after the log of the email expires", async () => {
    const purged = runSqlLocally(`
      \\set QUIET on
      begin;
      set local app.purge_context = 'true';
      delete from public.email_logs where user_id = '${userId}' returning template;
      commit;
    `);
    expect(purged).toBe("welcome");
    const { data, error } = await admin.rpc("has_welcome_email", { p_user_id: userId });
    expect(error).toBeNull();
    expect(data).toBe(true);
  });
});
