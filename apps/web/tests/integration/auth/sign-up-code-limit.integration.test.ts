import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { runSqlLocally } from "@/tests/utils/run-sql";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const newClient = (key: string | undefined) =>
  createClient(suiteAddress("SUPABASE_URL"), key || "unset", {
    auth: { persistSession: false, autoRefreshToken: false },
  });

describe.skipIf(!RUN)("the tries and the number of sign-up codes (integration)", () => {
  const service = newClient(process.env.SUPABASE_SERVICE_ROLE_KEY);
  const visitor = newClient(process.env.SUPABASE_PUBLISHABLE_KEY);
  let email: string;
  let userId: string | undefined;

  beforeEach(() => {
    email = `sign-up-code-${randomUUID()}@example.test`;
    userId = undefined;
  });
  afterEach(() => deleteTestUser(service, userId));

  async function newToken() {
    const { data, error } = await service.auth.admin.generateLink({
      type: "signup",
      email,
      password: "Password123!",
    });
    if (error) throw new Error(`sign-up fixture failed: ${error.message}`);
    userId = data.user.id;
    return data.properties.hashed_token;
  }

  const createCode = (tokenHash: string) =>
    service.rpc("create_sign_up_code", { p_email: email, p_token_hash: tokenHash });

  async function codeFor(tokenHash: string): Promise<string> {
    const { data, error } = await createCode(tokenHash);
    if (error) throw new Error(`code fixture failed: ${error.message}`);
    return data;
  }

  async function tryCode(code: string, address = email) {
    const { data, error } = await visitor.functions.invoke<{
      data: { status: string; token_hash: string | null };
    }>("redeem-sign-up-code", { body: { email: address, code } });
    expect(error).toBeNull();
    return data?.data;
  }

  const wrong = (code: string) => (code === "000000" ? "111111" : "000000");
  const refused = (status: string) => ({ status, token_hash: null });
  const makeCodesOld = (age: string) =>
    runSqlLocally(
      `update public.sign_up_codes set created_at = now() - interval '${age}'
       where address_hash = sha256(convert_to('${email}', 'UTF8'))`,
    );

  it("trades the right code for a token that opens the account, after two wrong ones", async () => {
    const token = await newToken();
    const code = await codeFor(token);
    expect(code).toMatch(/^\d{6}$/);
    expect(await tryCode(wrong(code))).toEqual(refused("wrong_code"));
    expect(await tryCode(wrong(code))).toEqual(refused("wrong_code"));

    expect(await tryCode(code, email.toUpperCase())).toEqual({ status: "ok", token_hash: token });
    const owner = newClient(process.env.SUPABASE_PUBLISHABLE_KEY);
    const proved = await owner.auth.verifyOtp({ type: "signup", token_hash: token });
    expect(proved.data.user?.id).toBe(userId);
    expect(await tryCode(code)).toEqual(refused("wrong_code"));
  });

  it("kills the code at the third wrong try, and only a new one works", async () => {
    const code = await codeFor(await newToken());
    await tryCode(wrong(code));
    await tryCode(wrong(code));
    expect(await tryCode(wrong(code))).toEqual(refused("code_used_up"));
    expect(await tryCode(code)).toEqual(refused("code_used_up"));

    const newest = await codeFor(await newToken());
    expect(await tryCode(newest)).toMatchObject({ status: "ok" });
  });

  it("counts every try when many arrive at once", async () => {
    const code = await codeFor(await newToken());
    const answers = await Promise.all(Array.from({ length: 12 }, () => tryCode(wrong(code))));
    expect(answers.filter((answer) => answer?.status === "wrong_code")).toHaveLength(2);
    expect(await tryCode(code)).toEqual(refused("code_used_up"));
  });

  it("repeats the code and keeps its tries when Supabase Auth repeats the same email", async () => {
    const token = await newToken();
    const [code, repeated] = await Promise.all([codeFor(token), codeFor(token)]);
    expect(repeated).toBe(code);
    for (const _ of [1, 2, 3]) await tryCode(wrong(code));
    expect(await codeFor(token)).toBe(code);
    expect(await tryCode(code)).toEqual(refused("code_used_up"));
  });

  it("cannot be tried through the REST API, where a caller can undo the count", async () => {
    const code = await codeFor(await newToken());
    const { error } = await visitor.rpc("redeem_sign_up_code", { p_email: email, p_code: code });
    expect(error?.code).toBe("42501");
  });

  it("forgets a code after ten minutes, and an earlier one when a new one goes out", async () => {
    const earlier = await codeFor(await newToken());
    const latest = await codeFor(await newToken());
    if (earlier !== latest) expect(await tryCode(earlier)).toEqual(refused("wrong_code"));
    makeCodesOld("9 minutes");
    expect(await tryCode(latest)).toMatchObject({ status: "ok" });
    makeCodesOld("11 minutes");
    expect(await tryCode(latest)).toEqual(refused("wrong_code"));
  });

  it("answers an address without a sign-up like a wrong code", async () => {
    expect(await tryCode("000000")).toEqual(refused("wrong_code"));
  });

  it("makes five codes an hour for an address, also when they are asked for at once", async () => {
    const asked = await Promise.all(Array.from({ length: 8 }, () => createCode(randomUUID())));
    const refusals = asked.flatMap(({ error }) => (error ? [error.code] : []));
    expect(refusals).toEqual(["SUC01", "SUC01", "SUC01"]);

    makeCodesOld("61 minutes");
    expect((await createCode(randomUUID())).error).toBeNull();
  });
});
