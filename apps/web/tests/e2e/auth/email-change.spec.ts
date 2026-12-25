import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  open,
  waitNetworkIdle,
  waitForSelector,
  waitForUrlContains,
  fill,
  click,
  close,
} from "./helpers/agent-browser";
import { clearMailpit, getEmailLink } from "./helpers/mailpit";
import { createAdminClient } from "./helpers/supabase-admin";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("E2E");
const APP_URL = suiteAddress("APP_URL");

const E2E_TEST_TIMEOUT_MS = 120_000;

const RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const FIXTURE_PASSWORD = "Ab12345678.";
const BOTH_ADDRESSES_CONFIRM = process.env.E2E_CONFIRMATIONS === "1";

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

describe.skipIf(!RUN)("Account email-change E2E (TC011)", () => {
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
    "changes the email once every address that must confirm it does",
    async () => {
      const oldEmail = `change-old-${RUN_ID}@example.com`;
      const newEmail = `change-new-${RUN_ID}@example.com`;
      const createRes = await adminClient.auth.admin.createUser({
        email: oldEmail,
        password: FIXTURE_PASSWORD,
        email_confirm: true,
      });
      if (createRes.error || !createRes.data.user) {
        throw new Error(
          `admin.createUser failed for ${oldEmail}: ${createRes.error?.message ?? "no user"}`,
        );
      }
      createdUserId = createRes.data.user.id;

      const startedAt = new Date();

      await open(`${APP_URL}/login`);
      await waitForSelector("input[name=password]", 20_000);
      await fill("input[name=email]", oldEmail);
      await fill("input[name=password]", FIXTURE_PASSWORD);
      await click("button[type=submit]");
      await waitForUrlContains("/portal");

      await open(`${APP_URL}/portal/account/security`);
      await waitForSelector('[data-testid="change-email-trigger"]', 20_000);
      await click('[data-testid="change-email-trigger"]');

      await waitForSelector("input[name=currentPassword]", 10_000);
      await fill("input[name=currentPassword]", FIXTURE_PASSWORD);
      await fill("input[name=email]", newEmail);
      await click("button[type=submit]");
      await waitNetworkIdle();

      const linkSentTo = (address: string) =>
        getEmailLink(address, {
          since: startedAt,
          subjectIncludes: "Approve your email change",
          timeoutMs: 20_000,
        });
      const confirm = async (link: string) => {
        await open(link);
        await waitForSelector("button[type=submit]");
        await click("button[type=submit]");
        await waitNetworkIdle();
      };
      const [linkToNew, linkToOld] = [await linkSentTo(newEmail), await linkSentTo(oldEmail)];

      await confirm(linkToNew);
      if (BOTH_ADDRESSES_CONFIRM) {
        const halfway = await adminClient.auth.admin.getUserById(createdUserId);
        expect(halfway.data.user?.email, "one link alone must not move the account").toBe(oldEmail);
        await confirm(linkToOld);
      }

      let changed = false;
      for (let i = 0; i < 10; i++) {
        const { data } = await adminClient.auth.admin.getUserById(createdUserId);
        if (data?.user?.email === newEmail) {
          changed = true;
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
      expect(changed, `user email should be updated to ${newEmail}`).toBe(true);
    },
    E2E_TEST_TIMEOUT_MS,
  );
});
