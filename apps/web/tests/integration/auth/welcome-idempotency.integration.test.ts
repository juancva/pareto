import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { serviceClient } from "../../utils/suite-clients";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

describe.skipIf(!RUN)("one Welcome for each person (integration)", () => {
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

  it("remembers the welcome without moving the version that an open form holds", async () => {
    const isWelcomed = async () => {
      const { data, error } = await admin.rpc("has_welcome_email", { p_user_id: userId });
      expect(error).toBeNull();
      return data;
    };
    const version = async () =>
      (await admin.from("profiles").select("updated_at").eq("id", userId).single()).data;
    expect(await isWelcomed()).toBe(false);
    const versionBefore = await version();
    const { error } = await admin.rpc("mark_welcome_sent", { p_user_id: userId });
    expect(error).toBeNull();
    expect(versionBefore).not.toBeNull();
    expect(await version()).toEqual(versionBefore);
    expect(await isWelcomed()).toBe(true);
  });
});
