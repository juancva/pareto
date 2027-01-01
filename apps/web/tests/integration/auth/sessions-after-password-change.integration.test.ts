import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { serviceClient, visitorClient } from "@/tests/utils/suite-clients";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const OLD_PASSWORD = "Password123!";
const NEW_PASSWORD = "Cd12345678.";

describe.skipIf(!RUN)("a person changes their password (integration)", () => {
  const service = serviceClient();
  let userId: string;
  let email: string;

  async function sessionWithPassword(): Promise<SupabaseClient> {
    const client = visitorClient();
    const { error } = await client.auth.signInWithPassword({ email, password: OLD_PASSWORD });
    if (error) throw new Error(`sign in failed: ${error.message}`);
    return client;
  }

  const passwordOpensTheAccount = async (password: string) =>
    (await visitorClient().auth.signInWithPassword({ email, password })).error === null;

  async function sessionOfRecoveryLink(): Promise<SupabaseClient> {
    const link = await service.auth.admin.generateLink({ type: "recovery", email });
    if (link.error) throw new Error(`generateLink failed: ${link.error.message}`);
    const client = visitorClient();
    const token_hash = link.data.properties.hashed_token;
    const { error } = await client.auth.verifyOtp({ type: "recovery", token_hash });
    if (error) throw new Error(`recovery failed: ${error.message}`);
    return client;
  }

  beforeEach(async () => {
    email = `sessions-after-password-${randomUUID()}@example.test`;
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
    ["the current password", sessionWithPassword, OLD_PASSWORD],
    ["a recovery link", sessionOfRecoveryLink, undefined],
  ])(
    "closes the other sessions when it changes with %s",
    async (_proof, openSession, current_password) => {
      const elsewhere = await sessionWithPassword();
      const here = await openSession();
      expect((await elsewhere.auth.refreshSession()).error).toBeNull();

      const changed = await here.auth.updateUser({ password: NEW_PASSWORD, current_password });
      expect(changed.error).toBeNull();

      expect((await elsewhere.auth.refreshSession()).error).not.toBeNull();
      const stillOpen = await here.auth.refreshSession();
      expect(stillOpen.error).toBeNull();
      expect(stillOpen.data.session?.user.id).toBe(userId);
      expect(await passwordOpensTheAccount(NEW_PASSWORD)).toBe(true);
    },
  );

  it.each([
    ["no current password", undefined, "current_password_required"],
    ["a wrong one", "Zz12345678.", "current_password_invalid"],
  ])("refuses the change with %s", async (_what, current_password, code) => {
    const client = await sessionWithPassword();
    const { error } = await client.auth.updateUser({ password: NEW_PASSWORD, current_password });

    expect(error?.code).toBe(code);
    expect(await passwordOpensTheAccount(OLD_PASSWORD)).toBe(true);
    expect(await passwordOpensTheAccount(NEW_PASSWORD)).toBe(false);
  });
});
