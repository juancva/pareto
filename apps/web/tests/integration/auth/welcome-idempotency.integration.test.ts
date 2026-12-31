import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { runSqlLocally } from "@/tests/utils/run-sql";
import { serviceClient } from "../../utils/suite-clients";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

describe.skipIf(!RUN)("one email, one log (integration)", () => {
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

  it("remembers the welcome, also after its log expires, without moving the version that an open form holds", async () => {
    const isWelcomed = async () => {
      const { data, error } = await admin.rpc("has_welcome_email", { p_user_id: userId });
      expect(error).toBeNull();
      return data;
    };
    const version = async () =>
      (await admin.from("profiles").select("updated_at").eq("id", userId).single()).data;
    expect(await isWelcomed()).toBe(false);
    const versionBefore = await version();
    const { error } = await admin.rpc("log_email", {
      p_to_email: email,
      p_subject: "Welcome",
      p_template: "welcome",
      p_user_id: userId,
    });
    expect(error).toBeNull();
    expect(versionBefore).not.toBeNull();
    expect(await version()).toEqual(versionBefore);
    expect(await isWelcomed()).toBe(true);

    const purged = runSqlLocally(`
      \\set QUIET on
      begin;
      set local app.purge_context = 'true';
      delete from public.email_logs where user_id = '${userId}' returning template;
      commit;
    `);
    expect(purged).toBe("welcome");
    expect(await isWelcomed()).toBe(true);
  });

  it("logs once an email that the provider answers twice with the same id", async () => {
    const sent = { p_to_email: email, p_subject: "Code", p_template: "signup" };
    const log = async (id: string) =>
      (await admin.rpc("log_email", { ...sent, p_provider_id: `${RUN_ID}-${id}` })).error;
    const atOnce = Array.from({ length: 8 }, () => log("a"));
    expect(await Promise.all([...atOnce, log("b")])).toEqual(Array(9).fill(null));
    expect(await log("b")).toBeNull();
    const { data } = await admin
      .from("email_logs")
      .select("provider_id")
      .like("provider_id", `${RUN_ID}-%`)
      .order("provider_id");
    expect(data).toEqual([{ provider_id: `${RUN_ID}-a` }, { provider_id: `${RUN_ID}-b` }]);
  });
});
