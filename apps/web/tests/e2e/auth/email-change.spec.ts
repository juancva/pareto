import { afterEach, describe, expect, it } from "vitest";
import {
  open,
  waitForSelector,
  waitForUrlContains,
  fill,
  click,
  close,
  waitForText,
} from "./helpers/agent-browser";
import { getEmailLink } from "./helpers/mailpit";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { giveName } from "@/tests/utils/test-person";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "../../utils/suite-address";
import { serviceClient } from "@/tests/utils/suite-clients";

const RUN = requireSuiteEnv("E2E");
const APP_URL = suiteAddress("APP_URL");

const E2E_TEST_TIMEOUT_MS = 120_000;

const RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const FIXTURE_PASSWORD = "Password123!";
const BOTH_ADDRESSES_CONFIRM = process.env.E2E_CONFIRMATIONS === "1";

describe.skipIf(!RUN)("Account email-change E2E", () => {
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
    "changes the email once every address that must confirm it does",
    async () => {
      const oldEmail = `change-old-${RUN_ID}@example.test`;
      const newEmail = `change-new-${RUN_ID}@example.test`;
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
      await giveName(adminClient, createdUserId);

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
      await waitForText("Confirmation sent");

      const linkSentTo = (address: string) =>
        getEmailLink(address, {
          since: startedAt,
          subjectIncludes: "Approve your email address change",
          timeoutMs: 20_000,
        });
      const confirm = async (link: string) => {
        await open(link);
        await waitForSelector("button[type=submit]");
        await click("button[type=submit]");
      };
      const [linkToNew, linkToOld] = [await linkSentTo(newEmail), await linkSentTo(oldEmail)];

      await confirm(linkToNew);
      if (BOTH_ADDRESSES_CONFIRM) {
        await waitForText("open the link we sent to your other address");
        const halfway = await adminClient.auth.admin.getUserById(createdUserId);
        expect(halfway.data.user?.email, "one link alone must not move the account").toBe(oldEmail);
        await confirm(linkToOld);
      }

      const { id } = createRes.data.user;
      await expect
        .poll(async () => (await adminClient.auth.admin.getUserById(id)).data.user?.email, {
          timeout: 15_000,
        })
        .toBe(newEmail);
    },
    E2E_TEST_TIMEOUT_MS,
  );
});
