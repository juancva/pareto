import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { runSqlLocally } from "@/tests/utils/run-sql";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const SUPABASE_URL = suiteAddress("SUPABASE_URL");
const PASSWORD = "Password123!";
const RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const newClient = (key: string | undefined) =>
  createClient(SUPABASE_URL, key ?? "", {
    auth: { persistSession: false, autoRefreshToken: false },
  });

describe.skipIf(!RUN)("profile email follows auth.users (integration)", () => {
  let service: SupabaseClient;
  let userId: string;
  const oldEmail = `email-sync-old-${RUN_ID}@example.test`;
  const newEmail = `email-sync-new-${RUN_ID}@example.test`;

  const setPassword = async () => {
    const { error } = await service.auth.admin.updateUserById(userId, { password: PASSWORD });
    expect(error).toBeNull();
  };

  const signIn = () =>
    newClient(process.env.SUPABASE_PUBLISHABLE_KEY).auth.signInWithPassword({
      email: newEmail,
      password: PASSWORD,
    });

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

  it("removes the linked providers and keeps the way in with email", async () => {
    runSqlLocally(`
      insert into auth.identities (user_id, provider, provider_id, identity_data, created_at, updated_at)
      select '${userId}', provider, provider || '-${RUN_ID}', jsonb_build_object('email', '${oldEmail}'), now(), now()
      from unnest(array['google', 'github', 'apple']) as provider
    `);
    const providers = async () => {
      const { data, error } = await service.auth.admin.getUserById(userId);
      expect(error).toBeNull();
      return data.user?.identities?.map(({ provider }) => provider).sort();
    };
    expect(await providers()).toEqual(["apple", "email", "github", "google"]);

    const { error } = await service.rpc("close_user_sessions", { p_user_id: userId });
    expect(error).toBeNull();
    expect(await providers()).toEqual(["email"]);

    const recovery = await service.auth.admin.generateLink({ type: "recovery", email: newEmail });
    const opened = await newClient(process.env.SUPABASE_PUBLISHABLE_KEY).auth.verifyOtp({
      type: "recovery",
      token_hash: recovery.data.properties?.hashed_token ?? "",
    });
    expect(opened.error).toBeNull();
    expect(opened.data.user?.id).toBe(userId);
  });

  it("removes the password, records no change by the user, and records the next one", async () => {
    const recorded = () =>
      runSqlLocally(
        `select count(*) from public.audit_logs where user_id = '${userId}' and action = 'password_changed'`,
      );
    await setPassword();
    expect((await signIn()).error).toBeNull();
    const before = Number(recorded());

    const { error } = await service.rpc("close_user_sessions", { p_user_id: userId });
    expect(error).toBeNull();
    expect((await signIn()).error?.code).toBe("invalid_credentials");
    expect(Number(recorded())).toBe(before);

    await setPassword();
    expect((await signIn()).error).toBeNull();
    expect(Number(recorded())).toBe(before + 1);
  });

  it("cancels an email change the user had asked for, also when its code is typed", async () => {
    const requested = `email-sync-requested-${RUN_ID}@example.test`;
    const { data, error: linkError } = await service.auth.admin.generateLink({
      type: "email_change_new",
      email: newEmail,
      newEmail: requested,
    });
    expect(linkError).toBeNull();

    const { error } = await service.rpc("close_user_sessions", { p_user_id: userId });
    expect(error).toBeNull();

    const typed = await newClient(process.env.SUPABASE_PUBLISHABLE_KEY).auth.verifyOtp({
      type: "email_change",
      email: requested,
      token: data.properties?.email_otp ?? "",
    });
    expect(typed.error?.code).toBe("otp_expired");
    expect(await profileEmail()).toBe(newEmail);
  });

  it("still rejects a user writing the email on their own profile", async () => {
    await setPassword();
    const client = newClient(process.env.SUPABASE_PUBLISHABLE_KEY);
    const { error: signInError } = await client.auth.signInWithPassword({
      email: newEmail,
      password: PASSWORD,
    });
    expect(signInError).toBeNull();

    const { error } = await client
      .from("profiles")
      .update({ email: `forged-${RUN_ID}@example.test` })
      .eq("id", userId);
    expect(error?.code).toBe("42501");
    expect(await profileEmail()).toBe(newEmail);
  });
});
