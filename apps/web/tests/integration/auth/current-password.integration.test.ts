import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const SUPABASE_URL = suiteAddress("SUPABASE_URL");
const OLD_PASSWORD = "Password123!";
const NEW_PASSWORD = "Cd12345678.";

const newClient = (key: string | undefined) =>
  createClient(SUPABASE_URL, key ?? "", {
    auth: { persistSession: false, autoRefreshToken: false },
  });

describe.skipIf(!RUN)("a password change needs the current password (integration)", () => {
  const service = newClient(process.env.SUPABASE_SERVICE_ROLE_KEY || "unset");
  let userId: string;
  let email: string;

  const passwordOpensTheAccount = async (password: string) => {
    const client = newClient(process.env.SUPABASE_PUBLISHABLE_KEY);
    const { error } = await client.auth.signInWithPassword({ email, password });
    return error === null;
  };

  async function sessionWithPassword(): Promise<SupabaseClient> {
    const client = newClient(process.env.SUPABASE_PUBLISHABLE_KEY);
    const { error } = await client.auth.signInWithPassword({ email, password: OLD_PASSWORD });
    if (error) throw new Error(`sign in failed: ${error.message}`);
    return client;
  }

  beforeEach(async () => {
    email = `current-password-${randomUUID()}@example.test`;
    const { data, error } = await service.auth.admin.createUser({
      email,
      password: OLD_PASSWORD,
      email_confirm: true,
    });
    if (error || !data.user) throw new Error(`createUser failed: ${error?.message}`);
    userId = data.user.id;
  });

  afterEach(async () => {
    await deleteTestUser(service, userId);
  });

  it.each([
    ["none", undefined, "current_password_required"],
    ["a wrong one", "Zz12345678.", "current_password_invalid"],
  ])("refuses the change with %s", async (_what, current_password, code) => {
    const client = await sessionWithPassword();
    const { error } = await client.auth.updateUser({ password: NEW_PASSWORD, current_password });

    expect(error?.code).toBe(code);
    expect(await passwordOpensTheAccount(OLD_PASSWORD)).toBe(true);
    expect(await passwordOpensTheAccount(NEW_PASSWORD)).toBe(false);
  });

  it("accepts the change with the right one", async () => {
    const client = await sessionWithPassword();
    const { error } = await client.auth.updateUser({
      password: NEW_PASSWORD,
      current_password: OLD_PASSWORD,
    });

    expect(error).toBeNull();
    expect(await passwordOpensTheAccount(NEW_PASSWORD)).toBe(true);
  });

  it("does not ask for it in the session of a recovery link", async () => {
    const link = await service.auth.admin.generateLink({ type: "recovery", email });
    if (link.error) throw new Error(`generateLink failed: ${link.error.message}`);
    const client = newClient(process.env.SUPABASE_PUBLISHABLE_KEY);
    const opened = await client.auth.verifyOtp({
      type: "recovery",
      token_hash: link.data.properties.hashed_token,
    });
    expect(opened.error).toBeNull();

    expect((await client.auth.updateUser({ password: NEW_PASSWORD })).error).toBeNull();
    expect(await passwordOpensTheAccount(NEW_PASSWORD)).toBe(true);
  });
});
