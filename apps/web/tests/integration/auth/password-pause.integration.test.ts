import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { runSqlLocally } from "@/tests/utils/run-sql";
import { serviceClient, visitorClient } from "@/tests/utils/suite-clients";
import { createSignedInPerson } from "@/tests/utils/test-person";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const RIGHT = "Password123!";
const WRONG = "Zz12345678.";
const NEW = "Cd12345678.";
const REFUSED = {
  status: 400,
  code: "invalid_credentials",
  message: "Invalid login credentials",
};

describe.skipIf(!RUN)("the password pause of an account (integration)", () => {
  const service = serviceClient();
  let email: string;
  let userId: string;
  let owner: SupabaseClient;

  async function answerTo(password: string, address = email) {
    const { error } = await visitorClient().auth.signInWithPassword({ email: address, password });
    return error && { status: error.status, code: error.code, message: error.message };
  }

  async function tryWrong(times: number) {
    for (let done = 0; done < times; done++) expect(await answerTo(WRONG)).toEqual(REFUSED);
  }

  const countOf = (id = userId) =>
    runSqlLocally(
      `select wrong_tries || ' tries, ' ||
         coalesce(round(extract(epoch from paused_until - now()) / 60) || ' minutes', 'no pause')
       from identity_private.password_tries where auth_user_id = '${id}'`,
    );

  const endOfThePause = () =>
    runSqlLocally(
      `select paused_until from identity_private.password_tries where auth_user_id = '${userId}'`,
    );

  const endThePause = () =>
    runSqlLocally(
      `update identity_private.password_tries set paused_until = now() - interval '1 second'
       where auth_user_id = '${userId}'`,
    );

  async function newLink(type: "recovery" | "magiclink") {
    const { data, error } = await service.auth.admin.generateLink({ type, email });
    if (error) throw new Error(`${type} link failed: ${error.message}`);
    return data.properties.hashed_token;
  }

  beforeEach(async () => {
    ({ id: userId, email, client: owner } = await createSignedInPerson(service, "password-pause"));
  });

  afterEach(() => deleteTestUser(service, userId));

  it("gives one answer to an unknown address, a wrong password and any password in a pause", async () => {
    expect(await answerTo(RIGHT, `nobody-${email}`)).toEqual(REFUSED);
    await tryWrong(10);
    expect(await answerTo(WRONG)).toEqual(REFUSED);
    expect(await answerTo(RIGHT)).toEqual(REFUSED);
  });

  it("starts from zero after a right password", async () => {
    await tryWrong(9);
    expect(await answerTo(RIGHT)).toBeNull();
    expect(countOf()).toBe("");
    await tryWrong(9);
    expect(await answerTo(RIGHT)).toBeNull();
  });

  it("makes one pause of many wrong tries at once", async () => {
    await tryWrong(8);
    const answers = await Promise.all(Array.from({ length: 20 }, () => answerTo(WRONG)));
    expect(answers).toEqual(answers.map(() => REFUSED));
    expect(countOf()).toBe("10 tries, 15 minutes");
  });

  it("counts every try when the first ones arrive at once", async () => {
    await Promise.all(Array.from({ length: 7 }, () => answerTo(WRONG)));
    expect(countOf()).toBe("7 tries, no pause");
  });

  it("neither extends nor counts with the tries of a pause", async () => {
    await tryWrong(10);
    const end = endOfThePause();
    await tryWrong(3);
    expect(await answerTo(RIGHT)).toEqual(REFUSED);
    expect(endOfThePause()).toBe(end);
    expect(countOf()).toBe("10 tries, 15 minutes");
  });

  it("lets the right password in when the pause ends", async () => {
    await tryWrong(10);
    endThePause();
    expect(await answerTo(RIGHT)).toBeNull();
    expect(countOf()).toBe("");
  });

  it("pauses for one hour at each further ten", async () => {
    await tryWrong(10);
    endThePause();
    await tryWrong(9);
    expect(countOf()).toBe("19 tries, no pause");
    await tryWrong(1);
    expect(countOf()).toBe("20 tries, 60 minutes");
    expect(await answerTo(RIGHT)).toEqual(REFUSED);

    endThePause();
    await tryWrong(10);
    expect(countOf()).toBe("30 tries, 60 minutes");
  });

  describe("a new password", () => {
    it("ends the pause when a reset is completed, and not when its link is asked for", async () => {
      await tryWrong(10);
      const token_hash = await newLink("recovery");
      expect(await answerTo(RIGHT)).toEqual(REFUSED);

      const recovered = visitorClient();
      expect((await recovered.auth.verifyOtp({ type: "recovery", token_hash })).error).toBeNull();
      expect(countOf()).toBe("10 tries, 15 minutes");
      expect((await recovered.auth.updateUser({ password: NEW })).error).toBeNull();
      expect(countOf()).toBe("");
      expect(await answerTo(NEW)).toBeNull();
    });

    it("ends the pause from the account page", async () => {
      await tryWrong(10);
      const changed = await owner.auth.updateUser({ password: NEW, current_password: RIGHT });
      expect(changed.error).toBeNull();
      expect(await answerTo(NEW)).toBeNull();
    });

    it("ends the pause when an admin sets it", async () => {
      await tryWrong(10);
      const changed = await service.auth.admin.updateUserById(userId, { password: NEW });
      expect(changed.error).toBeNull();
      expect(await answerTo(NEW)).toBeNull();
    });

    it("ends the pause when it is the first one of who proved the email", async () => {
      await deleteTestUser(service, userId);
      const { data, error } = await service.auth.admin.generateLink({
        type: "signup",
        email,
        password: RIGHT,
      });
      if (error) throw new Error(`sign-up fixture failed: ${error.message}`);
      userId = data.user.id;
      await tryWrong(10);

      const proved = visitorClient();
      const { hashed_token: token_hash } = data.properties;
      expect((await proved.auth.verifyOtp({ type: "signup", token_hash })).error).toBeNull();
      expect(countOf()).toBe("10 tries, 15 minutes");
      expect((await proved.auth.updateUser({ password: NEW })).error).toBeNull();
      expect(await answerTo(NEW)).toBeNull();
    });

    it("is not the same one stored again with another encryption", async () => {
      await tryWrong(10);
      runSqlLocally(
        `update auth.users set encrypted_password = extensions.crypt('${RIGHT}', extensions.gen_salt('bf', 6)),
           updated_at = now()
         where id = '${userId}'`,
      );
      expect(countOf()).toBe("10 tries, 15 minutes");
      expect(await answerTo(RIGHT)).toEqual(REFUSED);
      endThePause();
      expect(await answerTo(RIGHT)).toBeNull();
    });
  });

  it("keeps the open sessions and the login links working in a pause", async () => {
    await tryWrong(10);
    expect(await answerTo(RIGHT)).toEqual(REFUSED);
    expect((await owner.auth.getUser()).data.user?.id).toBe(userId);
    expect((await owner.auth.refreshSession()).error).toBeNull();

    const token_hash = await newLink("magiclink");
    const byLink = await visitorClient().auth.verifyOtp({ type: "magiclink", token_hash });
    expect(byLink.error).toBeNull();
  });

  it("checks passwords as if the pause did not exist when the count fails, and records it", async () => {
    await tryWrong(1);
    runSqlLocally(`
      create function identity_private.break_the_count() returns trigger language plpgsql as
        $$ begin raise exception 'the count is broken'; end $$;
      create trigger break_the_count before update or delete on identity_private.password_tries
        for each row when (old.auth_user_id = '${userId}')
        execute function identity_private.break_the_count();
    `);
    try {
      expect(await answerTo(WRONG)).toEqual(REFUSED);
      expect(await answerTo(RIGHT)).toBeNull();
    } finally {
      runSqlLocally("drop function identity_private.break_the_count() cascade");
    }
    expect(countOf()).toBe("1 tries, no pause");

    const { data, error } = await service
      .from("system_logs")
      .select("level, source, message, context")
      .eq("context->>auth_user_id", userId);
    expect(error).toBeNull();
    const failure = {
      level: "error",
      source: "auth.password_pause",
      message: "A password was checked without the pause",
      context: { auth_user_id: userId, error: "P0001 the count is broken" },
    };
    expect(data).toEqual([failure, failure]);
  });

  it("leaves no count behind when the login is deleted", async () => {
    const deletedId = userId;
    await tryWrong(1);
    expect(countOf(deletedId)).toBe("1 tries, no pause");
    await deleteTestUser(service, deletedId);
    expect(countOf(deletedId)).toBe("");
  });

  it("cannot be run by a visitor, a signed-in person or the secret key", async () => {
    const event = { user_id: userId, valid: true };
    await tryWrong(1);
    for (const client of [visitorClient(), owner, service]) {
      const { error } = await client.rpc("password_verification_attempt_hook", { event });
      expect(error?.code).toBe("42501");
    }
    expect(countOf()).toBe("1 tries, no pause");
  });

  it("gives its function to Supabase Auth alone and its table to no role but the ones that operate the database", () => {
    const rolesWith = (privilege: string) =>
      runSqlLocally(`
        select string_agg(rolname, ',') from pg_roles
        where not rolsuper and rolname <> 'postgres' and rolname !~ '^pg_'
          and not pg_has_role(oid, 'pg_read_all_data', 'member') and ${privilege}
      `);
    const onTheTable = "'identity_private.password_tries', 'select, insert, update, delete'";

    expect(
      rolesWith(
        "has_function_privilege(oid, 'public.password_verification_attempt_hook(jsonb)', 'execute')",
      ),
    ).toBe("supabase_auth_admin");
    expect(rolesWith(`has_table_privilege(oid, ${onTheTable})`)).toBe("");
    expect(rolesWith("has_schema_privilege(oid, 'identity_private', 'usage')")).toBe("");
    expect(
      runSqlLocally(
        "select relrowsecurity and relforcerowsecurity from pg_class where oid = 'identity_private.password_tries'::regclass",
      ),
    ).toBe("t");
  });
});
