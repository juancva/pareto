import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { runSqlLocally } from "../../utils/run-sql";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const SUPABASE_URL = suiteAddress("SUPABASE_URL");
const PASSWORD = "Password123!";
const ONE_SIGNUP = [{ action: "signup", entity_type: "auth" }];

const newClient = (key: string | undefined) =>
  createClient(SUPABASE_URL, key ?? "", {
    auth: { persistSession: false, autoRefreshToken: false },
  });

describe.skipIf(!RUN)("sign-ups recorded by the database (integration)", () => {
  let service: SupabaseClient;
  const createdUserIds: string[] = [];

  const recordedSignups = async (userId: string) => {
    const { data, error } = await service
      .from("audit_logs")
      .select("action, entity_type")
      .eq("user_id", userId)
      .eq("action", "signup");
    expect(error).toBeNull();
    return data;
  };

  const createUser = async (emailConfirm: boolean) => {
    const email = `signup-audit-${randomUUID()}@example.test`;
    const { data, error } = await service.auth.admin.createUser({
      email,
      password: PASSWORD,
      email_confirm: emailConfirm,
    });
    if (error || !data.user) throw new Error(`createUser failed: ${error?.message}`);
    createdUserIds.push(data.user.id);
    return { id: data.user.id, email };
  };

  beforeAll(() => {
    service = newClient(process.env.SUPABASE_SERVICE_ROLE_KEY);
  });

  afterAll(async () => {
    for (const userId of createdUserIds) await deleteTestUser(service, userId);
  });

  it("writes nothing until the email is confirmed, and then one row", async () => {
    const { id } = await createUser(false);
    expect(await recordedSignups(id)).toEqual([]);

    const { error } = await service.auth.admin.updateUserById(id, { email_confirm: true });
    expect(error).toBeNull();
    expect(await recordedSignups(id)).toEqual(ONE_SIGNUP);
  });

  it("writes one row for an account born confirmed, and none on later sign-ins", async () => {
    const { id, email } = await createUser(true);
    expect(await recordedSignups(id)).toEqual(ONE_SIGNUP);

    const client = newClient(process.env.SUPABASE_PUBLISHABLE_KEY);
    for (let visit = 0; visit < 2; visit++) {
      const { error } = await client.auth.signInWithPassword({ email, password: PASSWORD });
      expect(error).toBeNull();
    }
    expect(await recordedSignups(id)).toEqual(ONE_SIGNUP);
  });

  it("leaves a trace of a refused sign-up, with the account id and nothing personal", () => {
    const id = randomUUID();
    const nameTooLong = "Maria".repeat(21);
    const signUp = () =>
      runSqlLocally(`
        set client_min_messages to log;
        begin;
        insert into auth.users (id, email, raw_user_meta_data)
        values ('${id}', 'signup-audit-${id}@example.test', '{"first_name": "${nameTooLong}"}');
        rollback;
      `);

    expect(signUp).toThrow(`LOG:  auto_create_profile failed: user_id=${id} sqlstate=23514\n`);
    expect(signUp).not.toThrow(/Maria|@example\.test/);
  });

  it("lets no signed-in person invent one", async () => {
    const { id, email } = await createUser(true);
    const client = newClient(process.env.SUPABASE_PUBLISHABLE_KEY);
    expect((await client.auth.signInWithPassword({ email, password: PASSWORD })).error).toBeNull();

    const row = { user_id: id, action: "signup", entity_type: "auth" };
    expect((await client.from("audit_logs").insert(row)).error?.code).toBe("42501");
    const logged = await client.rpc("log_audit_event", {
      p_user_id: id,
      p_action: "signup",
      p_entity_type: "auth",
    });
    expect(logged.error?.code).toBe("42501");
    expect((await client.rpc("record_signup")).error).not.toBeNull();
    expect(await recordedSignups(id)).toEqual(ONE_SIGNUP);
  });
});
