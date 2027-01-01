import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  check,
  click,
  clickButton,
  clickOption,
  close,
  evalJs,
  fill,
  open,
  setCookie,
  setViewport,
  waitForSelector,
  waitForText,
  waitForUrlContains,
} from "./auth/helpers/agent-browser";
import { provisionOAuthFixture, type FixtureHandle } from "./auth/fixtures/oauth-session";
import { getEmailCode, getEmailLink } from "./auth/helpers/mailpit";
import { sayWhoYouAre } from "./auth/helpers/welcome";
import { brand } from "@/lib/brand";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { serviceClient } from "@/tests/utils/suite-clients";
import { suiteAddress } from "../utils/suite-address";

const RUN = requireSuiteEnv("E2E");
const SIGN_UP_ASKS_TO_CONFIRM = process.env.E2E_CONFIRMATIONS === "1";
const APP_URL = suiteAddress("APP_URL");
const PASSWORD = "Password123!";
const E2E_TEST_TIMEOUT_MS = 120_000;

describe.skipIf(!RUN)("An invitation to the app by email (E2E)", () => {
  const service = serviceClient();
  let inviter: FixtureHandle;
  let guest: string;

  async function signInAsTheInviter() {
    await open(`${APP_URL}/`);
    await evalJs('localStorage.setItem("cookie-consent", "denied")');
    for (const cookie of inviter.cookies) {
      await setCookie({ ...cookie, path: "/", sameSite: "Lax" });
    }
  }

  async function inviteAsAdmin() {
    await open(`${APP_URL}/admin/users`);
    await waitForText("Invite a user");
    await clickButton("Invite a user");
    await waitForSelector("[role=dialog] input[name=email]");
    await fill("[role=dialog] input[name=email]", guest);
    await click("[role=dialog] [role=combobox]");
    await clickOption("Admin");
    await fill("[role=dialog] input[name=repeatedEmail]", guest);
    await clickButton("Send invitation");
    await waitForText(`Invitation sent to ${guest}`);
  }

  async function signUp() {
    await setViewport(1280, 900);
    await fill("input[name=email]", guest);
    await fill("input[name=password]", PASSWORD);
    await fill("input[name=confirmPassword]", PASSWORD);
    await check("#terms");
    const since = new Date();
    await click("button[type=submit]");
    if (!SIGN_UP_ASKS_TO_CONFIRM) return;
    await waitForSelector("input[name=code]");
    await fill("input[name=code]", await getEmailCode(guest, { since }));
    await clickButton("Confirm email");
  }

  beforeEach(async () => {
    inviter = await provisionOAuthFixture({ appRole: "admin" });
    guest = `app-guest-${randomUUID()}@example.test`;
  });

  afterEach(async () => {
    await close();
    const { data } = await service.from("profiles").select("id").eq("email", guest).maybeSingle();
    if (data) await deleteTestUser(service, data.id);
    await service.from("app_invitations").delete().eq("email", guest);
    await inviter.cleanup();
  });

  it(
    "takes a new person from the email to the admin area, as an App Admin",
    async () => {
      const since = new Date();
      await signInAsTheInviter();
      await inviteAsAdmin();
      const link = await getEmailLink(guest, {
        since,
        subjectIncludes: "You're invited",
        linkPattern: /https?:\/\/[^"\s]+\/invitation\?token=[0-9a-f]+/,
      });
      await close();

      await open(link);
      await waitForText("You were invited");
      await click("a[href^='/sign-up']");
      await waitForSelector("input[name=confirmPassword]");
      await signUp();
      await waitForUrlContains("/invitation?token=", 20_000);
      await waitForText(`Join ${brand.appName}`);
      await waitForText("invited you to be an Admin");
      await clickButton("Accept invitation");
      await sayWhoYouAre();
      expect(await waitForUrlContains("/admin/", 20_000)).toBe("/admin/dashboard");

      await open(`${APP_URL}/admin/users`);
      await waitForText(guest);

      await open(link);
      await waitForText("This invitation no longer works");
    },
    E2E_TEST_TIMEOUT_MS,
  );
});
