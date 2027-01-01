import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  check,
  click,
  clickButton,
  close,
  evalJs,
  fill,
  open,
  setViewport,
  waitForSelector,
  waitForText,
  waitForUrlContains,
} from "./auth/helpers/agent-browser";
import { getEmailCode, getEmailLink } from "./auth/helpers/mailpit";
import { sayWhoYouAre } from "./auth/helpers/welcome";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import { publicIdOf, setMembership } from "@/tests/utils/memberships";
import { giveName } from "@/tests/utils/test-person";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { serviceClient, visitorClient } from "@/tests/utils/suite-clients";

const RUN = requireSuiteEnv("E2E");
const SIGN_UP_ASKS_TO_CONFIRM = process.env.E2E_CONFIRMATIONS === "1";
const PASSWORD = "Password123!";
const E2E_TEST_TIMEOUT_MS = 90_000;

describe.skipIf(!RUN)("An invitation by email (E2E)", () => {
  const admin = serviceClient();
  let workspaceId: string;
  let publicId: string;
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
    await giveName(admin, data.user.id);
    return data.user.id;
  }

  async function sendInvitation() {
    const caller = visitorClient();
    await caller.auth.signInWithPassword({ email: owner, password: PASSWORD });
    const { error } = await caller.functions.invoke("send-workspace-invitation", {
      body: { workspace_id: publicId, email: guest, workspace_role: "admin" },
    });
    if (error) throw new Error(`the invitation was not sent: ${await error.context?.text?.()}`);
  }

  beforeEach(async () => {
    workspaceId = randomUUID();
    owner = `owner-${workspaceId}@example.test`;
    guest = `guest-${workspaceId}@example.test`;
    const { error } = await admin.from("workspaces").insert({ id: workspaceId, name: "Acme" });
    if (error) throw new Error(`workspace fixture failed: ${error.message}`);
    publicId = await publicIdOf(admin, "workspaces", workspaceId);
    await setMembership(admin, workspaceId, await createPerson(owner), "owner");

    const since = new Date();
    await sendInvitation();
    link = await getEmailLink(guest, {
      since,
      subjectIncludes: "You're invited",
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
    await admin.from("workspaces").delete().eq("id", workspaceId);
  });

  async function guestMemberships() {
    const { data, error } = await admin
      .from("workspace_members")
      .select("workspace_id, workspace_role, profiles!workspace_members_user_id_fkey!inner(email)")
      .eq("profiles.email", guest);
    expect(error).toBeNull();
    return data?.map(({ workspace_id, workspace_role }) => [workspace_id, workspace_role]);
  }

  const seesSignedOutPage = async () => {
    await waitForText("You were invited");
    expect(await evalJs("document.querySelector('main')?.innerText")).not.toContain("Acme");
  };

  const seesInvitation = () =>
    expect
      .poll(() => evalJs("document.querySelector('main')?.innerText"), {
        timeout: 20_000,
        interval: 300,
      })
      .toContain("Join Acme");

  it(
    "brings a new person back from sign-up, and gives them only that workspace",
    async () => {
      await open(link);
      await seesSignedOutPage();
      await evalJs("window.isStillTheInvitation = true");
      await click("a[href^='/sign-up']");
      await setViewport(1280, 900);
      await waitForSelector("input[name=confirmPassword]");
      expect(
        await evalJs("window.isStillTheInvitation === true"),
        "the no-referrer policy of the invitation follows the person into sign-up",
      ).toBe("false");
      expect(
        await evalJs("document.referrer === ''"),
        "the sign-up page learns the address of the invitation",
      ).toBe("true");
      await fill("input[name=email]", guest);
      await fill("input[name=password]", PASSWORD);
      await fill("input[name=confirmPassword]", PASSWORD);
      await check("#terms");
      const since = new Date();
      await click("button[type=submit]");
      if (SIGN_UP_ASKS_TO_CONFIRM) {
        await waitForSelector("input[name=code]");
        await fill("input[name=code]", await getEmailCode(guest, { since }));
        await clickButton("Confirm email");
      }
      await waitForUrlContains("/invitation?token=", 20_000);
      await seesInvitation();
      await clickButton("Accept invitation");
      await sayWhoYouAre();
      expect(await waitForUrlContains("/portal/w/", 20_000)).toBe(`/portal/w/${publicId}`);
      expect(await guestMemberships()).toEqual([[workspaceId, "admin"]]);
    },
    E2E_TEST_TIMEOUT_MS,
  );

  it(
    "brings a person with an account back from sign-in, and declining opens their own",
    async () => {
      await createPerson(guest);
      await open(link);
      await seesSignedOutPage();
      await click("a[href^='/login']");
      await waitForSelector("input[name=password]");
      await fill("input[name=email]", guest);
      await fill("input[name=password]", PASSWORD);
      await click("button[type=submit]");
      await waitForUrlContains("/invitation?token=", 20_000);
      await seesInvitation();
      await clickButton("Decline invitation");
      const landing = await waitForUrlContains("/portal/w/", 20_000);
      const memberships = await guestMemberships();
      expect(memberships).toEqual([[expect.not.stringMatching(workspaceId), "owner"]]);
      const ownId = memberships?.[0]?.[0] ?? "";
      expect(landing).toBe(`/portal/w/${await publicIdOf(admin, "workspaces", ownId)}`);
    },
    E2E_TEST_TIMEOUT_MS,
  );
});
