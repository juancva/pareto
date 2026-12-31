import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { subjectsSentTo, waitForEmailTo } from "@/tests/e2e/auth/helpers/mailpit";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { commitOnceSomeoneWaits, isHoldingItsLocks, runSqlLocally } from "@/tests/utils/run-sql";
import { serviceClient, visitorClient } from "@/tests/utils/suite-clients";
import { createSignedInPerson, setProfile } from "@/tests/utils/test-person";
import { letTheDatabaseCallEdgeFunctions, setVaultSecrets } from "@/tests/utils/vault";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const RIGHT = "Password123!";
const WRONG = "Zz12345678.";
const NEW = "Cd12345678.";
const REFUSED = {
  status: 400,
  code: "invalid_credentials",
  message: "Invalid login credentials",
};

const NOTICE = "Your password is paused for 15 minutes";
const pausedFor = (minutes: number) => ({
  entity_type: "auth",
  entity_id: null,
  before_data: null,
  after_data: { minutes: minutes },
  ip_address: null,
});

describe.skipIf(!RUN)("the password pause of an account (integration)", () => {
  const service = serviceClient();
  let email: string;
  let userId: string;
  let owner: SupabaseClient;
  let restoreVault: () => void;
  let lastRequestBefore: number;
  const loginsOfThisSuite: string[] = [];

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
         coalesce(round(extract(epoch from pause_ends_at - now()) / 60) || ' minutes', 'no pause')
       from identity_private.password_tries where auth_user_id = '${id}'`,
    );

  const endOfThePause = () =>
    runSqlLocally(
      `select pause_ends_at from identity_private.password_tries where auth_user_id = '${userId}'`,
    );

  const endThePause = () =>
    runSqlLocally(
      `update identity_private.password_tries set pause_ends_at = now() - interval '1 second'
       where auth_user_id = '${userId}'`,
    );

  async function newLink(type: "recovery" | "magiclink") {
    const { data, error } = await service.auth.admin.generateLink({ type, email });
    if (error) throw new Error(`${type} link failed: ${error.message}`);
    return data.properties.hashed_token;
  }

  const lastRequest = () =>
    Number(
      runSqlLocally(
        "select case when is_called then last_value else 0 end from net.http_request_queue_id_seq",
      ),
    );

  async function noticesSent() {
    const requested = lastRequest() - lastRequestBefore;
    const answered = () =>
      Number(
        runSqlLocally(`select count(*) from net._http_response where id > ${lastRequestBefore}`),
      );
    await expect.poll(answered, { timeout: 20_000, interval: 200 }).toBe(requested);
    return subjectsSentTo(email);
  }

  async function pausesInTheAuditLog() {
    const { data, error } = await service
      .from("audit_logs")
      .select("entity_type, entity_id, before_data, after_data, ip_address")
      .eq("user_id", userId)
      .eq("action", "password_paused")
      .order("created_at");
    expect(error).toBeNull();
    return data;
  }

  async function failuresInTheSystemLog() {
    const { data, error } = await service
      .from("system_logs")
      .select("level, source, message, context")
      .eq("context->>auth_user_id", userId)
      .order("id");
    if (error) throw new Error(`system_logs could not be read: ${error.message}`);
    return data;
  }

  const failuresOfThePause = async () =>
    (await failuresInTheSystemLog()).filter(({ source }) => source === "auth.password_pause");

  async function expectAlerts(times: number) {
    const alert = {
      level: "error",
      source: "send-security-notice",
      message: "a part of the password pause failed, and the System Log says which",
      context: { auth_user_id: userId },
    };
    const alerts = async () =>
      (await failuresInTheSystemLog()).filter(({ source }) => source === "send-security-notice");
    await expect.poll(alerts, { timeout: 20_000 }).toEqual(Array(times).fill(alert));
  }

  const failure = (message: string, details = {}) => ({
    level: "error",
    source: "auth.password_pause",
    message,
    context: { auth_user_id: userId, error: "P0001 forced failure", ...details },
  });

  const aMinutePassesSinceTheLastAlert = () =>
    runSqlLocally(`
      begin;
      set local app.purge_context = 'true';
      with recent as (
        delete from public.system_logs
        where source = 'auth.password_pause' and created_at > now() - interval '1 minute'
          and context->>'auth_user_id' = any('{${loginsOfThisSuite.join()}}')
        returning level, source, message, context, created_at
      )
      insert into public.system_logs (level, source, message, context, created_at)
      select level, source, message, context, created_at - interval '1 minute' from recent;
      commit;
    `);

  const anyChangeOfTheCount = () =>
    `update or delete on identity_private.password_tries
     for each row when (old.auth_user_id = '${userId}')`;

  async function whileItFails(changeOfRows: string, attempt: () => Promise<void>) {
    runSqlLocally(`
      create function identity_private.force_a_failure() returns trigger language plpgsql as
        $$ begin raise exception 'forced failure'; end $$;
      create trigger force_a_failure before ${changeOfRows}
        execute function identity_private.force_a_failure();
    `);
    try {
      await attempt();
    } finally {
      runSqlLocally("drop function identity_private.force_a_failure() cascade");
    }
  }

  async function whileTheVaultIsEmpty(attempt: () => Promise<void>) {
    setVaultSecrets({});
    try {
      await attempt();
    } finally {
      letTheDatabaseCallEdgeFunctions();
    }
  }

  beforeAll(() => {
    restoreVault = letTheDatabaseCallEdgeFunctions();
  });
  afterAll(() => {
    aMinutePassesSinceTheLastAlert();
    restoreVault();
  });

  beforeEach(async () => {
    aMinutePassesSinceTheLastAlert();
    lastRequestBefore = lastRequest();
    ({ id: userId, email, client: owner } = await createSignedInPerson(service, "password-pause"));
    loginsOfThisSuite.push(userId);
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
    expect(await pausesInTheAuditLog()).toEqual([pausedFor(15)]);
    expect(await noticesSent()).toEqual([NOTICE]);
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

  describe("a right password that waits for another login of the same account", () => {
    const answerAfter = async (sqlOfTheOther: string) => {
      const other = commitOnceSomeoneWaits(sqlOfTheOther);
      const answer = vi
        .waitUntil(isHoldingItsLocks, { timeout: 5_000 })
        .then(() => answerTo(RIGHT));
      return (await Promise.all([answer, other]))[0];
    };

    it("is refused when the other one starts a pause", async () => {
      await tryWrong(9);
      const answer = await answerAfter(
        `update identity_private.password_tries
         set wrong_tries = 10, pause_ends_at = now() + interval '15 minutes'
         where auth_user_id = '${userId}'`,
      );
      expect(answer).toEqual(REFUSED);
      expect(countOf()).toBe("10 tries, 15 minutes");
    });

    it("does not erase a wrong try that starts a new count meanwhile", async () => {
      await tryWrong(3);
      const answer = await answerAfter(
        `delete from identity_private.password_tries where auth_user_id = '${userId}';
         insert into identity_private.password_tries (auth_user_id, wrong_tries) values ('${userId}', 1)`,
      );
      expect(answer).toBeNull();
      expect(countOf()).toBe("1 tries, no pause");
    });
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
    expect(await pausesInTheAuditLog()).toEqual([pausedFor(15), pausedFor(60), pausedFor(60)]);
    expect(await noticesSent()).toEqual([NOTICE]);
  });

  describe("the notice", () => {
    it("is sent again for the first pause of a new count, and says how to get in", async () => {
      await tryWrong(10);
      const { Text = "" } = await waitForEmailTo(email, { since: new Date(0) });
      expect(Text.replace(/\s+/g, " ")).toContain("Nobody got in with those attempts");
      expect(Text).toContain("/forgot-password");

      endThePause();
      expect(await answerTo(RIGHT)).toBeNull();
      await tryWrong(9);
      expect(await noticesSent()).toEqual([NOTICE]);
      await tryWrong(1);
      expect(await noticesSent()).toEqual([NOTICE, NOTICE]);
    });

    it("does not go to an address that nobody confirmed", async () => {
      await deleteTestUser(service, userId);
      const { data, error } = await service.auth.admin.createUser({ email, password: RIGHT });
      if (error) throw new Error(`unconfirmed fixture failed: ${error.message}`);
      userId = data.user.id;
      await tryWrong(10);
      expect(countOf()).toBe("10 tries, 15 minutes");
      expect(await pausesInTheAuditLog()).toEqual([pausedFor(15)]);
      expect(lastRequest()).toBeGreaterThan(lastRequestBefore);
      expect(await noticesSent()).toEqual([]);
    });

    async function recipient() {
      const args = { p_auth_user_id: userId };
      const { data, error } = await service.rpc("get_security_notice_recipient", args);
      expect(error).toBeNull();
      return data;
    }

    it.each([
      [
        "a retired Login",
        () =>
          runSqlLocally(
            `update identity_private.logins set retired_at = now() where user_id = '${userId}'`,
          ),
      ],
      [
        "a Login of a soft-deleted Profile",
        () => setProfile(service, userId, { deleted_at: new Date().toISOString() }),
      ],
      [
        "a Login with an empty email",
        () => runSqlLocally(`update auth.users set email = '' where id = '${userId}'`),
      ],
    ])("does not go to %s", async (_who, change) => {
      expect(await recipient()).toHaveLength(1);
      await change();
      expect(await recipient()).toEqual([]);
    });

    it("goes only to a Login that exists, of an active User", async () => {
      expect(await recipient()).toEqual([{ user_id: userId, email }]);
      const deactivated_at = new Date().toISOString();
      await setProfile(service, userId, { is_active: false, deactivated_at });
      expect(await recipient()).toEqual([]);
      await setProfile(service, userId, { is_active: true, deactivated_at: null });
      expect(await recipient()).toHaveLength(1);
      await deleteTestUser(service, userId);
      expect(await recipient()).toEqual([]);
    });

    it("leaves the pause in place when it cannot be asked for, and that is recorded", async () => {
      await whileItFails("insert on net.http_request_queue for each row", async () => {
        await tryWrong(10);
        expect(await answerTo(RIGHT)).toEqual(REFUSED);
      });
      expect(await pausesInTheAuditLog()).toEqual([pausedFor(15)]);
      expect(await failuresInTheSystemLog()).toEqual([
        failure("Nobody was told about a Password Pause", { alert_error: "P0001 forced failure" }),
      ]);
    });

    it("alerts when only the notice cannot be asked for", async () => {
      const theNotice = `insert on net.http_request_queue for each row
        when (convert_from(new.body, 'utf8')::jsonb ? 'notice')`;
      await whileItFails(theNotice, () => tryWrong(10));
      expect(await failuresOfThePause()).toEqual([
        failure("Nobody was told about a Password Pause", { alert_requested: true }),
      ]);
      await expectAlerts(1);
      expect(await subjectsSentTo(email)).toEqual([]);
    });

    it("leaves one System Log row and the pause when the Vault is empty", async () => {
      await whileTheVaultIsEmpty(async () => {
        await tryWrong(10);
        expect(await answerTo(RIGHT)).toEqual(REFUSED);
      });
      expect(lastRequest()).toBe(lastRequestBefore);
      expect(await pausesInTheAuditLog()).toEqual([pausedFor(15)]);
      expect(await failuresInTheSystemLog()).toMatchObject([
        { context: { error: "P0001 the Vault secrets project_url and secret_key are missing" } },
      ]);
    });
  });

  describe("the Audit Log row", () => {
    it("is found by an App Admin who searches for the person", async () => {
      await tryWrong(10);
      const admin = await createSignedInPerson(service, "pause-reader");
      try {
        await setProfile(service, admin.id, { app_role: "admin" });
        const { data, error } = await admin.client.rpc("get_admin_audit_logs", {
          p_search: email,
          p_action: "password_paused",
        });
        expect(error).toBeNull();
        expect(data.data).toMatchObject([{ user_id: userId, after_data: { minutes: 15 } }]);
      } finally {
        await deleteTestUser(service, admin.id);
      }
    });

    it("leaves the pause and the notice in place when it cannot be written, and that is recorded", async () => {
      const newPause =
        "insert on public.audit_logs for each row when (new.action = 'password_paused')";
      await whileItFails(newPause, async () => {
        await tryWrong(10);
        expect(await answerTo(RIGHT)).toEqual(REFUSED);
      });
      expect(await pausesInTheAuditLog()).toEqual([]);
      expect(await noticesSent()).toEqual([NOTICE]);
      expect(await failuresOfThePause()).toEqual([
        failure("A Password Pause is not in the Audit Log", { alert_requested: true }),
      ]);
      await expectAlerts(1);
    });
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

    it("ends the pause when a signed-in person sets it with the current one", async () => {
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

    it.each([
      [
        "a signed-in person",
        () => owner.auth.updateUser({ password: NEW, current_password: RIGHT }),
      ],
      ["an admin", () => service.auth.admin.updateUserById(userId, { password: NEW })],
    ])(
      "of %s is saved when the count cannot be cleared, and that alerts",
      async (_who, setPassword) => {
        await tryWrong(10);
        await whileItFails(anyChangeOfTheCount(), async () => {
          expect((await setPassword()).error).toBeNull();
        });
        expect(countOf()).toBe("10 tries, 15 minutes");
        expect(await failuresOfThePause()).toEqual([
          failure("A new password did not end the pause", { alert_requested: true }),
        ]);
        await expectAlerts(1);
        endThePause();
        expect(await answerTo(NEW)).toBeNull();
      },
    );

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

  describe("an error in the count", () => {
    const UNCOUNTED = "A password was checked without the pause";

    it("lets passwords be checked as if the pause did not exist, and is recorded", async () => {
      await tryWrong(1);
      await whileItFails(anyChangeOfTheCount(), async () => {
        expect(await answerTo(WRONG)).toEqual(REFUSED);
        expect(await answerTo(RIGHT)).toBeNull();
      });
      expect(countOf()).toBe("1 tries, no pause");
      expect(await failuresOfThePause()).toEqual([
        failure(UNCOUNTED, { alert_requested: true }),
        failure(UNCOUNTED),
      ]);
    });

    it("alerts once a minute, without the address, when many logins fail at once", async () => {
      runSqlLocally("alter table identity_private.password_tries rename to broken_password_tries");
      try {
        await Promise.all(Array.from({ length: 12 }, () => answerTo(WRONG)));
        expect(await answerTo(RIGHT)).toBeNull();
        expect(lastRequest()).toBe(lastRequestBefore + 1);
        await expectAlerts(1);

        aMinutePassesSinceTheLastAlert();
        await Promise.all(Array.from({ length: 5 }, () => answerTo(WRONG)));
        expect(lastRequest()).toBe(lastRequestBefore + 2);
        await expectAlerts(2);
      } finally {
        runSqlLocally(
          "alter table identity_private.broken_password_tries rename to password_tries",
        );
      }
      expect(await failuresOfThePause()).toHaveLength(18);
    });

    it("alerts when the System Log cannot be written", async () => {
      await tryWrong(1);
      const newFailure = `insert on public.system_logs for each row
        when (new.source = 'auth.password_pause')`;
      await whileItFails(anyChangeOfTheCount(), async () => {
        runSqlLocally(`create trigger force_a_second_failure before ${newFailure}
          execute function identity_private.force_a_failure()`);
        expect(await answerTo(RIGHT)).toBeNull();
      });
      expect(await failuresOfThePause()).toEqual([]);
      await expectAlerts(1);
    });

    it("is in the System Log, with the reason why nobody was alerted, when the Vault is empty", async () => {
      await tryWrong(1);
      await whileTheVaultIsEmpty(() =>
        whileItFails(anyChangeOfTheCount(), async () => {
          expect(await answerTo(RIGHT)).toBeNull();
        }),
      );
      expect(await failuresInTheSystemLog()).toEqual([
        failure(UNCOUNTED, {
          alert_error: "P0001 the Vault secrets project_url and secret_key are missing",
        }),
      ]);
    });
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
