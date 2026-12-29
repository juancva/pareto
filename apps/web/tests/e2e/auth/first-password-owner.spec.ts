import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it } from "vitest";
import { getEmailCode } from "./helpers/mailpit";
import { createAdminClient, SUPABASE_URL } from "./helpers/supabase-admin";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { runSqlLocally } from "@/tests/utils/run-sql";

const RUN = requireSuiteEnv("E2E") && process.env.E2E_CONFIRMATIONS === "1";
const FIRST_PASSWORD = "Password123!";
const OWNER_PASSWORD = "Cd12345678.";

const newVisitor = () =>
  createClient(SUPABASE_URL, process.env.SUPABASE_PUBLISHABLE_KEY || "unset", {
    auth: { persistSession: false, autoRefreshToken: false },
  });

describe.skipIf(!RUN)("Two sign-ups with one address (E2E)", () => {
  let userId: string | undefined;

  afterEach(async () => {
    await deleteTestUser(createAdminClient(), userId);
  });

  it("opens the account only with the password of the person who proves the address", async () => {
    const email = `first-password-${randomUUID()}@example.test`;
    const signIn = (password: string) => newVisitor().auth.signInWithPassword({ email, password });

    const first = await newVisitor().auth.signUp({ email, password: FIRST_PASSWORD });
    expect(first.error).toBeNull();
    expect(first.data.session).toBeNull();
    userId = first.data.user?.id;

    runSqlLocally(
      `update auth.users set confirmation_sent_at = confirmation_sent_at - interval '10 minutes' where id = '${userId}'`,
    );
    const since = new Date();
    const owner = newVisitor();
    const second = await owner.auth.signUp({ email, password: OWNER_PASSWORD });
    expect(second.error).toBeNull();
    expect(second.data.session).toBeNull();

    const code = await getEmailCode(email, { since, timeoutMs: 20_000 });
    const direct = await owner.auth.verifyOtp({ type: "signup", email, token: code });
    expect(direct.error?.code).toBe("otp_expired");
    const redeemed = await owner.functions.invoke("redeem-sign-up-code", { body: { email, code } });
    expect(redeemed.data?.data?.status).toBe("ok");
    const { token_hash } = redeemed.data.data;
    const proved = await owner.auth.verifyOtp({ type: "signup", token_hash });
    expect(proved.error).toBeNull();
    expect(proved.data.user?.id).toBe(userId);
    expect((await signIn(FIRST_PASSWORD)).error?.code).toBe("invalid_credentials");

    expect((await owner.auth.updateUser({ password: OWNER_PASSWORD })).error).toBeNull();
    expect((await signIn(OWNER_PASSWORD)).data.user?.id).toBe(userId);
    expect((await signIn(FIRST_PASSWORD)).error?.code).toBe("invalid_credentials");
  });
});
