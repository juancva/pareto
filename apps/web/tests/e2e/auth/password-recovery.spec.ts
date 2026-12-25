import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  open,
  waitNetworkIdle,
  waitForSelector,
  waitForUrlContains,
  fill,
  click,
  evalJs,
  close,
} from "./helpers/agent-browser";
import { clearMailpit, getEmailLink, waitForEmailTo } from "./helpers/mailpit";
import { createAdminClient } from "./helpers/supabase-admin";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { runSqlLocally } from "@/tests/utils/run-sql";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("E2E");
const APP_URL = suiteAddress("APP_URL");

const E2E_TEST_TIMEOUT_MS = 90_000;

const RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const FIXTURE_PASSWORD = "Ab12345678.";
const NEW_PASSWORD = "RecoveryNewPass!2026";

async function assertAppReachable(): Promise<void> {
  try {
    const res = await fetch(APP_URL, { method: "HEAD" });
    if (!res.ok && res.status !== 405) {
      throw new Error(`HEAD ${APP_URL} returned ${res.status}`);
    }
  } catch (err) {
    throw new Error(
      `Dev server not reachable at ${APP_URL}. Run \`pnpm dev\` and retry.\n` +
        `Underlying error: ${(err as Error).message}`,
    );
  }
}

describe.skipIf(!RUN)("Password recovery E2E (TC007)", () => {
  let createdUserId: string | null = null;

  const adminClient = createAdminClient();

  beforeAll(async () => {
    await assertAppReachable();
  });

  beforeEach(async () => {
    await clearMailpit();
    createdUserId = null;
  });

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
      const email = `recovery-e2e-${RUN_ID}@example.com`;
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
      await waitNetworkIdle();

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

      await expect
        .poll(() => evalJs("document.body.innerText"), { timeout: 20_000, interval: 200 })
        .toContain("Password updated");
      await waitForUrlContains("/portal/o/", 20_000);
      await waitForEmailTo(email, { since: startedAt, subjectIncludes: "password was changed" });
    },
    E2E_TEST_TIMEOUT_MS,
  );
});
