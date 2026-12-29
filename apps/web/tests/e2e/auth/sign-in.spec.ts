import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  click,
  clickButton,
  close,
  evalJs,
  fill,
  open,
  waitForSelector,
  waitForUrlContains,
} from "./helpers/agent-browser";
import { getEmailLink } from "./helpers/mailpit";
import { createAdminClient } from "./helpers/supabase-admin";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("E2E");
const APP_URL = suiteAddress("APP_URL");
const TEST_TIMEOUT_MS = 90_000;
const PASSWORD = "Password123!";
const REQUESTED_PAGE = "/portal/account/security";
const ONLY_ON_THE_REQUESTED_PAGE = '[data-testid="change-email-trigger"]';

describe.skipIf(!RUN)("sign-in from a page that needs a session", () => {
  const admin = createAdminClient();
  let email: string;
  let userId: string | undefined;

  beforeEach(async () => {
    email = `sign-in-${crypto.randomUUID()}@example.test`;
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password: PASSWORD,
      email_confirm: true,
    });
    if (error) throw error;
    userId = data.user.id;

    await open(`${APP_URL}${REQUESTED_PAGE}`);
    await waitForUrlContains("/login?");
    await waitForSelector("input[name=password]");
    await fill("input[name=email]", email);
  });

  afterEach(async () => {
    await close();
    await deleteTestUser(admin, userId);
    userId = undefined;
  });

  async function expectRequestedPage() {
    await waitForSelector(ONLY_ON_THE_REQUESTED_PAGE);
    expect(await evalJs("location.pathname")).toBe(REQUESTED_PAGE);
  }

  it(
    "opens that page with a password",
    async () => {
      await fill("input[name=password]", PASSWORD);
      await click("button[type=submit]");
      await expectRequestedPage();
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "opens that page with a magic link, without typing the email again",
    async () => {
      const since = new Date();
      await clickButton("Sign in without password");
      await clickButton("Send magic link");

      await open(await getEmailLink(email, { since, timeoutMs: 20_000 }));
      await waitForSelector("button[type=submit]");
      await click("button[type=submit]");
      await expectRequestedPage();
    },
    TEST_TIMEOUT_MS,
  );
});
