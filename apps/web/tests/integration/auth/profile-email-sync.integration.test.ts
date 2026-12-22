import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const SUPABASE_URL = suiteAddress("SUPABASE_URL");
const PASSWORD = "Ab12345678.";
const RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const newClient = (key: string | undefined) =>
  createClient(SUPABASE_URL, key ?? "", {
    auth: { persistSession: false, autoRefreshToken: false },
  });

describe.skipIf(!RUN)("profile email follows auth.users (integration)", () => {
  let service: SupabaseClient;
  let userId: string;
  const oldEmail = `email-sync-old-${RUN_ID}@example.com`;
  const newEmail = `email-sync-new-${RUN_ID}@example.com`;

  const profileEmail = async () => {
    const { data, error } = await service
      .from("profiles")
      .select("email")
      .eq("id", userId)
      .single();
    expect(error).toBeNull();
    return data?.email;
  };

  beforeAll(async () => {
    service = newClient(process.env.SUPABASE_SERVICE_ROLE_KEY);
    const { data, error } = await service.auth.admin.createUser({
      email: oldEmail,
      password: PASSWORD,
      email_confirm: true,
    });
    if (error || !data.user) throw new Error(`createUser failed: ${error?.message}`);
    userId = data.user.id;
  });

  afterAll(async () => {
    await deleteTestUser(service, userId);
  });

  it("copies the new address when the auth email changes", async () => {
    expect(await profileEmail()).toBe(oldEmail);

    const { error } = await service.auth.admin.updateUserById(userId, {
      email: newEmail,
      email_confirm: true,
    });
    expect(error).toBeNull();

    expect(await profileEmail()).toBe(newEmail);
  });

  it("ends every open session of the user", async () => {
    const client = newClient(process.env.SUPABASE_PUBLISHABLE_KEY);
    const { error: signInError } = await client.auth.signInWithPassword({
      email: newEmail,
      password: PASSWORD,
    });
    expect(signInError).toBeNull();
    expect((await client.auth.refreshSession()).error).toBeNull();

    const { error } = await service.rpc("close_user_sessions", { p_user_id: userId });
    expect(error).toBeNull();
    expect((await client.auth.refreshSession()).error).not.toBeNull();
  });

  it("cancels a recovery link that was sent before the email changed", async () => {
    const link = async () => {
      const { data, error } = await service.auth.admin.generateLink({
        type: "recovery",
        email: newEmail,
      });
      if (error) throw error;
      return data.properties.hashed_token;
    };
    const open = async (tokenHash: string) =>
      newClient(process.env.SUPABASE_PUBLISHABLE_KEY).auth.verifyOtp({
        type: "recovery",
        token_hash: tokenHash,
      });

    expect((await open(await link())).error).toBeNull();

    const pending = await link();
    const { error } = await service.rpc("close_user_sessions", { p_user_id: userId });
    expect(error).toBeNull();
    expect((await open(pending)).data.session).toBeNull();
  });

  it("can keep one session, for a user who changes their own email", async () => {
    const signIn = async () => {
      const client = newClient(process.env.SUPABASE_PUBLISHABLE_KEY);
      const { error } = await client.auth.signInWithPassword({
        email: newEmail,
        password: PASSWORD,
      });
      expect(error).toBeNull();
      return client;
    };
    const kept = await signIn();
    const other = await signIn();
    const { data } = await kept.auth.getClaims();

    const { error } = await service.rpc("close_user_sessions", {
      p_user_id: userId,
      p_kept_session_id: data?.claims.session_id,
    });
    expect(error).toBeNull();
    expect((await kept.auth.refreshSession()).error).toBeNull();
    expect((await other.auth.refreshSession()).error).not.toBeNull();
  });

  it("still rejects a user writing the email on their own profile", async () => {
    const client = newClient(process.env.SUPABASE_PUBLISHABLE_KEY);
    const { error: signInError } = await client.auth.signInWithPassword({
      email: newEmail,
      password: PASSWORD,
    });
    expect(signInError).toBeNull();

    const { error } = await client
      .from("profiles")
      .update({ email: `forged-${RUN_ID}@example.com` })
      .eq("id", userId);
    expect(error?.code).toBe("42501");
    expect(await profileEmail()).toBe(newEmail);
  });
});
