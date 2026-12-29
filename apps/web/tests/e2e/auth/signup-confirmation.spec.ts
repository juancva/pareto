import { afterEach, describe, expect, it } from "vitest";
import type { User } from "@supabase/supabase-js";
import {
  open,
  waitForSelector,
  waitForUrlContains,
  fill,
  click,
  check,
  clickButton,
  close,
  waitForText,
} from "./helpers/agent-browser";
import { getEmailCode, subjectsSentTo } from "./helpers/mailpit";
import { consentsOf, publishedVersions } from "./helpers/legal-consent";
import { countRecordedSignups } from "./helpers/recorded-signups";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "../../utils/suite-address";
import { createSignedInPerson } from "@/tests/utils/test-person";
import { serviceClient, visitorClient } from "@/tests/utils/suite-clients";

const RUN = requireSuiteEnv("E2E") && process.env.E2E_CONFIRMATIONS === "1";
const APP_URL = suiteAddress("APP_URL");

const E2E_TEST_TIMEOUT_MS = 90_000;

const PASSWORD = "Password123!";

async function submitSignUp(email: string) {
  await open(`${APP_URL}/sign-up`);
  await waitForSelector("input[name=password]", 20_000);
  await fill("input[name=email]", email);
  await fill("input[name=password]", PASSWORD);
  await fill("input[name=confirmPassword]", PASSWORD);
  await check("#terms");
  await click("button[type=submit]");
}

const RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

describe.skipIf(!RUN)("Signup confirmation E2E", () => {
  let createdUserId: string | null = null;

  const adminClient = serviceClient();

  afterEach(async () => {
    await close().catch(() => undefined);
    if (createdUserId) {
      await deleteTestUser(adminClient, createdUserId);
      createdUserId = null;
    }
  });

  it(
    "opens the account with the emailed code, after a wrong one, and keeps the password typed",
    async () => {
      const email = `confirm-e2e-${RUN_ID}@example.test`;
      const startedAt = new Date();

      await submitSignUp(email);
      await waitForSelector("input[name=code]", 20_000);

      const code = await getEmailCode(email, {
        since: startedAt,
        subjectIncludes: "Confirm",
        timeoutMs: 20_000,
      });

      const { data: userLookup, error: lookupError } = await adminClient.auth.admin.listUsers();
      if (lookupError) throw lookupError;
      const createdUser = userLookup?.users?.find((u: User) => u.email === email);
      if (!createdUser) throw new Error("the signed-up user is not in auth.users");
      createdUserId = createdUser.id;
      expect(await consentsOf(adminClient, createdUserId)).toEqual([]);
      expect(await countRecordedSignups(adminClient, createdUserId)).toBe(0);

      await fill("input[name=code]", code === "000000" ? "111111" : "000000");
      await clickButton("Confirm email");
      await waitForText("That code is wrong or expired");

      await fill("input[name=code]", code);
      await clickButton("Confirm email");
      const location = await waitForUrlContains("/portal/o/");

      expect(location.startsWith("/portal/o/")).toBe(true);
      await expect
        .poll(() => consentsOf(adminClient, createdUser.id), { timeout: 15_000, interval: 500 })
        .toEqual(await publishedVersions(adminClient));
      const signIn = await visitorClient().auth.signInWithPassword({ email, password: PASSWORD });
      expect(signIn.data.user?.id).toBe(createdUser.id);
      expect(await countRecordedSignups(adminClient, createdUserId)).toBe(1);

      if (createdUserId) {
        let welcomeSent = false;
        for (let i = 0; i < 10; i++) {
          const { data } = await adminClient.rpc("has_welcome_email", {
            p_user_id: createdUserId,
          });
          if (data === true) {
            welcomeSent = true;
            break;
          }
          await new Promise((resolve) => setTimeout(resolve, 500));
        }
        expect(welcomeSent, "welcome email should be logged after confirmation-ON signup").toBe(
          true,
        );
      }
      expect(
        (await subjectsSentTo(email)).filter((subject) => /password/i.test(subject)),
        "choosing the first password is not a password change",
      ).toEqual([]);
    },
    E2E_TEST_TIMEOUT_MS,
  );

  it(
    "asks for a code, and sends none, when the email already has an account",
    async () => {
      const owner = await createSignedInPerson(adminClient, "taken-e2e");
      createdUserId = owner.id;

      await submitSignUp(owner.email);

      await waitForSelector("input[name=code]", 20_000);
      expect(await subjectsSentTo(owner.email)).toEqual([]);
    },
    E2E_TEST_TIMEOUT_MS,
  );

  it(
    "says that an address got too many codes, with the reason that crosses Supabase Auth",
    async () => {
      const email = `capped-e2e-${RUN_ID}@example.test`;
      for (const n of [1, 2, 3, 4, 5]) {
        const { error } = await adminClient.rpc("create_sign_up_code", {
          p_email: email,
          p_token_hash: `${RUN_ID}-${n}`,
        });
        expect(error).toBeNull();
      }

      await submitSignUp(email);
      await waitForText("Too many codes were sent to this address");
    },
    E2E_TEST_TIMEOUT_MS,
  );
});
