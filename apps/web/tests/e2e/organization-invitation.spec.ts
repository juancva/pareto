import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  check,
  click,
  clickButton,
  close,
  evalJs,
  fill,
  open,
  waitForSelector,
  waitForUrlContains,
} from "./auth/helpers/agent-browser";
import { getEmailLink } from "./auth/helpers/mailpit";
import { createAdminClient } from "./auth/helpers/supabase-admin";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import { setMembership } from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "../utils/suite-address";

const RUN = requireSuiteEnv("E2E");
const SIGN_UP_ASKS_TO_CONFIRM = process.env.E2E_CONFIRMATIONS === "1";
const PASSWORD = "Ab12345678.";
const E2E_TEST_TIMEOUT_MS = 90_000;

describe.skipIf(!RUN)("An invitation by email (E2E)", () => {
  const admin = createAdminClient();
  let organizationId: string;
  let owner: string;
  let guest: string;
  let link: string;

  async function createPerson(email: string) {
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password: PASSWORD,
      email_confirm: true,
    });
    if (error) throw new Error(`person fixture failed: ${error.message}`);
    return data.user.id;
  }

  async function sendInvitation() {
    const caller = createClient(
      suiteAddress("SUPABASE_URL"),
      process.env.SUPABASE_PUBLISHABLE_KEY ?? "",
      { auth: { persistSession: false } },
    );
    await caller.auth.signInWithPassword({ email: owner, password: PASSWORD });
    const { error } = await caller.functions.invoke("send-organization-invitation", {
      body: { organization_id: organizationId, email: guest, org_role: "admin" },
    });
    if (error) throw new Error(`the invitation was not sent: ${await error.context?.text?.()}`);
  }

  beforeEach(async () => {
    organizationId = randomUUID();
    owner = `owner-${organizationId}@example.com`;
    guest = `guest-${organizationId}@example.com`;
    const { error } = await admin
      .from("organizations")
      .insert({ id: organizationId, name: "Acme", slug: `invited-${organizationId}` });
    if (error) throw new Error(`organization fixture failed: ${error.message}`);
    await setMembership(admin, organizationId, await createPerson(owner), "owner");

    const since = new Date();
    await sendInvitation();
    link = await getEmailLink(guest, {
      since,
      subjectIncludes: "invitation",
      linkPattern: /https?:\/\/[^"\s]+\/invitation\?token=[0-9a-f]+/,
    });
  });

  afterEach(async () => {
    await close();
    const { data } = await admin.from("profiles").select("id").in("email", [owner, guest]);
    await deleteTestColleagues(
      admin,
      (data ?? []).map(({ id }) => id),
    );
    await admin.from("organizations").delete().eq("id", organizationId);
  });

  async function guestMemberships() {
    const { data, error } = await admin
      .from("organization_members")
      .select("organization_id, org_role, profiles!inner(email)")
      .eq("profiles.email", guest);
    expect(error).toBeNull();
    return data?.map(({ organization_id, org_role }) => [organization_id, org_role]);
  }

  const seesInvitation = () =>
    expect
      .poll(() => evalJs("document.querySelector('main')?.innerText"), {
        timeout: 20_000,
        interval: 300,
      })
      .toContain("Join Acme");

  it(
    "brings a new person back from sign-up, and gives them only that organization",
    async () => {
      await open(link);
      await waitForUrlContains("/login?return-url=");
      await waitForSelector("a[href^='/sign-up']");
      await click("a[href^='/sign-up']");
      await waitForSelector("input[name=confirmPassword]");
      await fill("input[name=email]", guest);
      await fill("input[name=password]", PASSWORD);
      await fill("input[name=confirmPassword]", PASSWORD);
      await check("#terms");
      const since = new Date();
      await click("button[type=submit]");
      if (SIGN_UP_ASKS_TO_CONFIRM) {
        await waitForUrlContains("/sign-up-success");
        await waitForSelector("a[href^='/login?return-url=%2Finvitation']");
        await open(await getEmailLink(guest, { since, subjectIncludes: "Confirm" }));
        await waitForSelector("button[type=submit]");
        await click("button[type=submit]");
      }
      await waitForUrlContains("/invitation?token=", 20_000);
      await seesInvitation();
      await clickButton("Accept invitation");
      expect(await waitForUrlContains("/portal/o/", 20_000)).toBe(`/portal/o/${organizationId}`);
      expect(await guestMemberships()).toEqual([[organizationId, "admin"]]);
    },
    E2E_TEST_TIMEOUT_MS,
  );

  it(
    "brings a person with an account back from sign-in, and declining opens their own",
    async () => {
      await createPerson(guest);
      await open(link);
      await waitForSelector("input[name=password]");
      await fill("input[name=email]", guest);
      await fill("input[name=password]", PASSWORD);
      await click("button[type=submit]");
      await waitForUrlContains("/invitation?token=", 20_000);
      await seesInvitation();
      await clickButton("Decline invitation");
      expect(await waitForUrlContains("/portal/o/", 20_000)).not.toContain(organizationId);
      expect((await guestMemberships())?.map(([id]) => id)).not.toContain(organizationId);
    },
    E2E_TEST_TIMEOUT_MS,
  );
});
