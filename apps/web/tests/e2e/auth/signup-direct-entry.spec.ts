import { afterEach, describe, expect, it } from "vitest";
import type { User } from "@supabase/supabase-js";
import {
  open,
  waitForSelector,
  waitForUrlContains,
  fill,
  click,
  check,
  close,
  setViewport,
} from "./helpers/agent-browser";
import { waitForEmailTo } from "./helpers/mailpit";
import { consentsOf, publishedVersions } from "./helpers/legal-consent";
import { countRecordedSignups } from "./helpers/recorded-signups";
import { sayWhoYouAre } from "./helpers/welcome";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "../../utils/suite-address";
import { serviceClient } from "@/tests/utils/suite-clients";

const RUN = requireSuiteEnv("E2E") && process.env.E2E_CONFIRMATIONS !== "1";
const APP_URL = suiteAddress("APP_URL");

const E2E_TEST_TIMEOUT_MS = 90_000;

const RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

describe.skipIf(!RUN)("Signup direct-entry E2E (zero-friction default)", () => {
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
    "signs up, lands on dashboard immediately, fires the welcome email and records the consent",
    async () => {
      const email = `direct-e2e-${RUN_ID}@example.test`;
      const password = "Password123!";
      const startedAt = new Date();

      await open(`${APP_URL}/sign-up`);
      await setViewport(1280, 900);
      await waitForSelector("input[name=password]", 20_000);

      await fill("input[name=email]", email);
      await fill("input[name=password]", password);
      await fill("input[name=confirmPassword]", password);

      await check("#terms");

      await click("button[type=submit]");
      await sayWhoYouAre();
      const location = await waitForUrlContains("/portal/w/");
      expect(location.startsWith("/portal/w/")).toBe(true);

      const { data: userLookup } = await adminClient.auth.admin.listUsers();
      const createdUser = userLookup?.users?.find((u: User) => u.email === email);
      expect(createdUser, "signed-up user should exist in auth.users").toBeTruthy();
      if (createdUser) createdUserId = createdUser.id;

      await waitForEmailTo(email, { since: startedAt, subjectIncludes: "Welcome to" });

      await expect
        .poll(() => consentsOf(adminClient, createdUser!.id), { timeout: 15_000, interval: 500 })
        .toEqual(await publishedVersions(adminClient));
      expect(await countRecordedSignups(adminClient, createdUser!.id)).toBe(1);
    },
    E2E_TEST_TIMEOUT_MS,
  );
});
