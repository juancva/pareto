import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const SUPABASE_URL = suiteAddress("SUPABASE_URL");
const FIRST_PASSWORD = "Password123!";
const SECOND_PASSWORD = "Cd12345678.";
const THIRD_PASSWORD = "Ef12345678.";

const newClient = (key: string | undefined) =>
  createClient(SUPABASE_URL, key ?? "", {
    auth: { persistSession: false, autoRefreshToken: false },
  });

const newAddress = () => `credential-audit-${randomUUID()}@example.test`;

describe.skipIf(!RUN)("password and email changes recorded by the database (integration)", () => {
  let service: SupabaseClient;
  let userId: string;
  let email = newAddress();

  const signIn = async (password: string) => {
    const client = newClient(process.env.SUPABASE_PUBLISHABLE_KEY);
    const { error } = await client.auth.signInWithPassword({ email, password });
    expect(error).toBeNull();
    return client;
  };

  const recorded = async (action: string, ofUser = userId) => {
    const { data, error } = await service
      .from("audit_logs")
      .select("entity_type, entity_id, before_data, after_data")
      .eq("user_id", ofUser)
      .eq("action", action);
    expect(error).toBeNull();
    return data;
  };

  const ROW_WITHOUT_VALUES = {
    entity_type: "auth",
    entity_id: null,
    before_data: null,
    after_data: null,
  };

  beforeAll(async () => {
    service = newClient(process.env.SUPABASE_SERVICE_ROLE_KEY);
    const { data, error } = await service.auth.admin.createUser({
      email,
      password: FIRST_PASSWORD,
      email_confirm: true,
    });
    if (error || !data.user) throw new Error(`createUser failed: ${error?.message}`);
    userId = data.user.id;
  });

  afterAll(async () => {
    await deleteTestUser(service, userId);
  });

  it("records one row per password change, whoever makes it, and none for a sign-in", async () => {
    const client = await signIn(FIRST_PASSWORD);
    expect(await recorded("password_changed")).toEqual([]);

    const changed = await client.auth.updateUser({
      password: SECOND_PASSWORD,
      current_password: FIRST_PASSWORD,
    });
    expect(changed.error).toBeNull();
    expect(await recorded("password_changed")).toEqual([ROW_WITHOUT_VALUES]);

    const byAdmin = await service.auth.admin.updateUserById(userId, { password: THIRD_PASSWORD });
    expect(byAdmin.error).toBeNull();
    await signIn(THIRD_PASSWORD);
    expect(await recorded("password_changed")).toEqual([ROW_WITHOUT_VALUES, ROW_WITHOUT_VALUES]);
  });

  it("records the request for an email change, and the change once the person confirms it", async () => {
    const newEmail = newAddress();
    const { data, error } = await service.auth.admin.generateLink({
      type: "email_change_new",
      email,
      newEmail,
    });
    expect(error).toBeNull();
    expect(await recorded("email_change_requested")).toEqual([ROW_WITHOUT_VALUES]);
    expect(await recorded("email_changed")).toEqual([]);

    const confirmed = await newClient(process.env.SUPABASE_PUBLISHABLE_KEY).auth.verifyOtp({
      type: "email_change",
      email: newEmail,
      token: data.properties!.email_otp,
    });
    expect(confirmed.error).toBeNull();
    email = newEmail;
    expect(await recorded("email_changed")).toEqual([ROW_WITHOUT_VALUES]);
    expect(await recorded("email_change_requested")).toEqual([ROW_WITHOUT_VALUES]);
  });

  it("adds no second row when an admin changes the email, which the admin action records", async () => {
    const before = await recorded("email_changed");
    const { error } = await service.auth.admin.updateUserById(userId, { email: newAddress() });
    expect(error).toBeNull();
    expect(await recorded("email_changed")).toEqual(before);
  });

  describe("an invited person", () => {
    let invitedId: string;
    let inviteTokenHash: string;

    beforeEach(async () => {
      const { data, error } = await service.auth.admin.generateLink({
        type: "invite",
        email: newAddress(),
      });
      if (error || !data.user) throw new Error(`invite failed: ${error?.message}`);
      invitedId = data.user.id;
      inviteTokenHash = data.properties.hashed_token;
    });

    afterEach(async () => {
      await deleteTestUser(service, invitedId);
    });

    it("leaves no row for the first password of an accepted invite, and one for the next", async () => {
      const client = newClient(process.env.SUPABASE_PUBLISHABLE_KEY);
      const accepted = await client.auth.verifyOtp({ type: "invite", token_hash: inviteTokenHash });
      expect(accepted.error).toBeNull();
      expect(await recorded("password_changed", invitedId)).toEqual([]);

      expect((await client.auth.updateUser({ password: SECOND_PASSWORD })).error).toBeNull();
      expect(await recorded("password_changed", invitedId)).toEqual([]);

      const changed = await client.auth.updateUser({
        password: THIRD_PASSWORD,
        current_password: SECOND_PASSWORD,
      });
      expect(changed.error).toBeNull();
      expect(await recorded("password_changed", invitedId)).toEqual([ROW_WITHOUT_VALUES]);
    });

    it("leaves a row for the first password of someone who joined without the invite link", async () => {
      const joined = await service.auth.admin.updateUserById(invitedId, { email_confirm: true });
      expect(joined.error).toBeNull();
      expect(await recorded("password_changed", invitedId)).toEqual([]);

      const first = await service.auth.admin.updateUserById(invitedId, {
        password: FIRST_PASSWORD,
      });
      expect(first.error).toBeNull();
      expect(await recorded("password_changed", invitedId)).toEqual([ROW_WITHOUT_VALUES]);
    });
  });
});
