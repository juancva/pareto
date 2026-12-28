import { afterEach, describe, it } from "vitest";
import {
  open,
  waitForSelector,
  waitForUrlContains,
  fill,
  click,
  close,
  waitForText,
} from "./helpers/agent-browser";
import { getEmailLink, waitForEmailTo } from "./helpers/mailpit";
import { createAdminClient } from "./helpers/supabase-admin";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { runSqlLocally } from "@/tests/utils/run-sql";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("E2E");
const APP_URL = suiteAddress("APP_URL");

const E2E_TEST_TIMEOUT_MS = 90_000;

const RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const FIXTURE_PASSWORD = "Password123!";
const NEW_PASSWORD = "RecoveryNewPass!2026";

describe.skipIf(!RUN)("Password recovery E2E", () => {
  let createdUserId: string | null = null;

  const adminClient = createAdminClient();

  afterEach(async () => {
    await close().catch(() => undefined);
    if (createdUserId) {
      await deleteTestUser(adminClient, createdUserId);
      createdUserId = null;
    }
  });

  it(
    "resets password via real recovery email, shows success and tells the person by email",
    async () => {
      const email = `recovery-e2e-${RUN_ID}@example.test`;
      const createRes = await adminClient.auth.admin.createUser({
        email,
        password: FIXTURE_PASSWORD,
        email_confirm: true,
      });
      if (createRes.error || !createRes.data.user) {
        throw new Error(
          `admin.createUser failed for ${email}: ${createRes.error?.message ?? "no user returned"}`,
        );
      }
      createdUserId = createRes.data.user.id;

      runSqlLocally(
        `update auth.users set email_confirmed_at = now() - interval '1 day' where id = '${createdUserId}'`,
      );

      const startedAt = new Date();

      await open(`${APP_URL}/forgot-password`);
      await waitForSelector("input[name=email]", 20_000);

      await fill("input[name=email]", email);
      await click("button[type=submit]");
      await waitForText("Check your email");

      const recoveryLink = await getEmailLink(email, {
        since: startedAt,
        subjectIncludes: "Reset",
        timeoutMs: 20_000,
      });

      await open(recoveryLink);
      await waitForSelector("button[type=submit]");
      await click("button[type=submit]");
      await waitForUrlContains("/update-password");

      await waitForSelector("input[name=password]", 20_000);
      await fill("input[name=password]", NEW_PASSWORD);
      await fill("input[name=confirmPassword]", NEW_PASSWORD);
      await click("button[type=submit]");

      await waitForText("Password updated");
      await waitForUrlContains("/portal/o/", 20_000);
      await waitForEmailTo(email, { since: startedAt, subjectIncludes: "password was changed" });
    },
    E2E_TEST_TIMEOUT_MS,
  );
});
