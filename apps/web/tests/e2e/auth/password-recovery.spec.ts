import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import {
  open,
  waitForSelector,
  waitForUrlContains,
  fill,
  click,
  close,
  waitForText,
  evalJs,
} from "./helpers/agent-browser";
import { extractLink, getEmailLink, waitForEmailTo } from "./helpers/mailpit";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "../../utils/suite-address";
import { serviceClient, visitorClient } from "@/tests/utils/suite-clients";
import { letTheDatabaseCallEdgeFunctions } from "@/tests/utils/vault";
import { ERROR_TEXT } from "@repo/db/errors";

const RUN = requireSuiteEnv("E2E");
const APP_URL = suiteAddress("APP_URL");

const E2E_TEST_TIMEOUT_MS = 90_000;

const RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const FIXTURE_PASSWORD = "Password123!";
const NEW_PASSWORD = "RecoveryNewPass!2026";

describe.skipIf(!RUN)("Password recovery E2E", () => {
  let createdUserId: string | null = null;

  const adminClient = serviceClient();
  let restoreVault: () => void;

  beforeAll(() => {
    restoreVault = letTheDatabaseCallEdgeFunctions();
  });
  afterAll(() => restoreVault());

  afterEach(async () => {
    await close().catch(() => undefined);
    if (createdUserId) {
      await deleteTestUser(adminClient, createdUserId);
      createdUserId = null;
    }
  });

  async function createAccount(email: string) {
    const { data, error } = await adminClient.auth.admin.createUser({
      email,
      password: FIXTURE_PASSWORD,
      email_confirm: true,
    });
    if (error) throw new Error(`admin.createUser failed for ${email}: ${error.message}`);
    createdUserId = data.user.id;
  }

  async function resetFromTheEmail(email: string, since: Date) {
    const recoveryLink = await getEmailLink(email, {
      since,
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
  }

  async function signInWith(email: string, password: string) {
    const { data, error } = await visitorClient().auth.signInWithPassword({ email, password });
    return error ? error.code : data.user.id;
  }

  async function refusedLoginWith(password: string) {
    await evalJs(`document.querySelector("[role=alert]")?.setAttribute("data-seen", "")`);
    await fill("input[name=password]", password);
    await click("button[type=submit]");
    await waitForSelector("[role=alert]:not([data-seen])");
    expect(await evalJs(`document.querySelector("[role=alert]").innerText`)).toBe(
      ERROR_TEXT.invalid_credentials,
    );
  }

  it(
    "resets password via real recovery email, shows success and tells the person by email",
    async () => {
      const email = `recovery-e2e-${RUN_ID}@example.test`;
      await createAccount(email);

      const startedAt = new Date();

      await open(`${APP_URL}/forgot-password`);
      await waitForSelector("input[name=email]", 20_000);

      await fill("input[name=email]", email);
      await click("button[type=submit]");
      await waitForText("Check your email");

      await resetFromTheEmail(email, startedAt);
      expect(await signInWith(email, FIXTURE_PASSWORD)).toBe("invalid_credentials");
      expect(await signInWith(email, NEW_PASSWORD)).toBe(createdUserId);
      await waitForEmailTo(email, { since: startedAt, subjectIncludes: "password was changed" });
    },
    E2E_TEST_TIMEOUT_MS,
  );

  it(
    "tells the owner by email that ten wrong passwords paused the right one, and its button leads to the reset that gets them in",
    async () => {
      const email = `paused-e2e-${RUN_ID}@example.test`;
      await createAccount(email);
      const startedAt = new Date();

      await open(`${APP_URL}/login`);
      await waitForSelector("input[name=password]");
      await fill("input[name=email]", email);
      for (let attempt = 1; attempt <= 10; attempt++) {
        await refusedLoginWith(`Wrong-Pass-${attempt}`);
      }
      await refusedLoginWith(FIXTURE_PASSWORD);

      const notice = await waitForEmailTo(email, {
        since: startedAt,
        subjectIncludes: "password is paused",
      });
      await open(extractLink(notice, /https?:\/\/\S+\/forgot-password/));
      await waitForSelector("input[name=email]");
      await fill("input[name=email]", email);
      await click("button[type=submit]");
      await waitForText("Check your email");
      await resetFromTheEmail(email, startedAt);

      expect(await signInWith(email, NEW_PASSWORD)).toBe(createdUserId);
    },
    E2E_TEST_TIMEOUT_MS,
  );
});
