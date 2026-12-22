import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { User } from "@supabase/supabase-js";
import {
  open,
  waitNetworkIdle,
  waitForSelector,
  waitForUrlContains,
  fill,
  click,
  check,
  close,
} from "./helpers/agent-browser";
import { consentsOf, publishedVersions } from "./helpers/legal-consent";
import { countRecordedSignups } from "./helpers/recorded-signups";
import { createAdminClient } from "./helpers/supabase-admin";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("E2E");
const APP_URL = suiteAddress("APP_URL");

const E2E_TEST_TIMEOUT_MS = 90_000;

const RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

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

describe.skipIf(!RUN)("Signup direct-entry E2E (zero-friction default)", () => {
  let createdUserId: string | null = null;

  const adminClient = createAdminClient();

  beforeAll(async () => {
    await assertAppReachable();
  });

  beforeEach(() => {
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
    "signs up, lands on dashboard immediately, fires the welcome email and records the consent",
    async () => {
      const email = `direct-e2e-${RUN_ID}@example.com`;
      const password = "Ab12345678.";

      await open(`${APP_URL}/sign-up`);
      await waitForSelector("input[name=password]", 20_000);

      await fill("input[name=email]", email);
      await fill("input[name=password]", password);
      await fill("input[name=confirmPassword]", password);

      await check("#terms");

      await click("button[type=submit]");
      await waitNetworkIdle();

      const location = await waitForUrlContains("/portal/dashboard");
      expect(location.startsWith("/portal/dashboard")).toBe(true);

      const { data: userLookup } = await adminClient.auth.admin.listUsers();
      const createdUser = userLookup?.users?.find((u: User) => u.email === email);
      expect(createdUser, "signed-up user should exist in auth.users").toBeTruthy();
      if (createdUser) createdUserId = createdUser.id;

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
      expect(welcomeSent, "welcome email should be logged after direct-entry signup").toBe(true);

      await expect
        .poll(() => consentsOf(adminClient, createdUser!.id), { timeout: 15_000, interval: 500 })
        .toEqual(await publishedVersions(adminClient));
      expect(await countRecordedSignups(adminClient, createdUser!.id)).toBe(1);
    },
    E2E_TEST_TIMEOUT_MS,
  );
});
