import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createClient, type User } from "@supabase/supabase-js";
import {
  open,
  waitForSelector,
  waitForUrlContains,
  fill,
  click,
  check,
  clickButton,
  close,
  evalJs,
} from "./helpers/agent-browser";
import { clearMailpit, getEmailCode } from "./helpers/mailpit";
import { consentsOf, publishedVersions } from "./helpers/legal-consent";
import { countRecordedSignups } from "./helpers/recorded-signups";
import { createAdminClient, SUPABASE_URL } from "./helpers/supabase-admin";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("E2E") && process.env.E2E_CONFIRMATIONS === "1";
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

describe.skipIf(!RUN)("Signup confirmation E2E (TC004)", () => {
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
    "opens the account with the emailed code, after a wrong one, and keeps the password typed",
    async () => {
      const email = `confirm-e2e-${RUN_ID}@example.com`;
      const password = "Ab12345678.";
      const startedAt = new Date();

      await open(`${APP_URL}/sign-up`);
      await waitForSelector("input[name=password]", 20_000);

      await fill("input[name=email]", email);
      await fill("input[name=password]", password);
      await fill("input[name=confirmPassword]", password);

      await check("#terms");

      await click("button[type=submit]");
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
      await expect
        .poll(() => evalJs("document.body.innerText"), { timeout: 15_000, interval: 300 })
        .toContain("That code is wrong or expired");

      await fill("input[name=code]", code);
      await clickButton("Confirm email");
      const location = await waitForUrlContains("/portal/o/");

      expect(location.startsWith("/portal/o/")).toBe(true);
      await expect
        .poll(() => consentsOf(adminClient, createdUser.id), { timeout: 15_000, interval: 500 })
        .toEqual(await publishedVersions(adminClient));
      const signIn = await createClient(
        SUPABASE_URL,
        process.env.SUPABASE_PUBLISHABLE_KEY || "unset",
        { auth: { persistSession: false } },
      ).auth.signInWithPassword({ email, password });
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
    },
    E2E_TEST_TIMEOUT_MS,
  );

  it(
    "says that an address got too many codes, with the reason that crosses Supabase Auth",
    async () => {
      const email = `capped-e2e-${RUN_ID}@example.com`;
      for (const n of [1, 2, 3, 4, 5]) {
        const { error } = await adminClient.rpc("create_sign_up_code", {
          p_email: email,
          p_token_hash: `${RUN_ID}-${n}`,
        });
        expect(error).toBeNull();
      }

      await open(`${APP_URL}/sign-up`);
      await waitForSelector("input[name=password]", 20_000);
      await fill("input[name=email]", email);
      await fill("input[name=password]", "Ab12345678.");
      await fill("input[name=confirmPassword]", "Ab12345678.");
      await check("#terms");
      await click("button[type=submit]");

      await expect
        .poll(() => evalJs("document.body.innerText"), { timeout: 15_000, interval: 300 })
        .toContain("Too many codes were sent to this address");
    },
    E2E_TEST_TIMEOUT_MS,
  );
});
