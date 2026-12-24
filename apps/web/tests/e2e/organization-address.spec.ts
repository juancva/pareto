import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { close, evalJs, open, setCookie, waitForUrlContains } from "./auth/helpers/agent-browser";
import { createAdminClient } from "./auth/helpers/supabase-admin";
import { provisionOAuthFixture, type FixtureHandle } from "./auth/fixtures/oauth-session";
import { setMembership } from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "../utils/suite-address";

const RUN = requireSuiteEnv("E2E");
const APP_URL = suiteAddress("APP_URL");
const E2E_TEST_TIMEOUT_MS = 90_000;

describe.skipIf(!RUN)("The organization in the address (E2E)", () => {
  const admin = createAdminClient();
  let person: FixtureHandle;
  let shared: string;

  beforeEach(async () => {
    person = await provisionOAuthFixture();
    shared = await createOrganization("Shared");
    await open(`${APP_URL}/`);
    for (const cookie of person.cookies) {
      await setCookie({ ...cookie, path: "/", sameSite: "Lax" });
    }
  });

  afterEach(async () => {
    await close();
    await person.cleanup();
    await admin.from("organizations").delete().eq("id", shared);
  });

  async function createOrganization(name: string) {
    const id = randomUUID();
    const { error } = await admin.from("organizations").insert({ id, name, slug: `address-${id}` });
    if (error) throw new Error(`organization fixture failed: ${error.message}`);
    return id;
  }

  async function leaveAll() {
    const { error } = await admin
      .from("organization_members")
      .update({ deleted_at: new Date().toISOString() })
      .eq("user_id", person.userId);
    if (error) throw new Error(`closing memberships failed: ${error.message}`);
  }

  const titleNow = () =>
    evalJs("document.querySelector('main :is(h1, [role=heading])')?.textContent ?? ''");
  const seesTitle = (title: string, repeatUntilTheBrowserListens = async () => {}) =>
    expect
      .poll(() => repeatUntilTheBrowserListens().then(titleNow), { timeout: 20_000, interval: 500 })
      .toBe(title);

  it(
    "lands on an own organization first, and later on the last one visited",
    async () => {
      await open(`${APP_URL}/portal`);
      const own = await waitForUrlContains("/portal/o/", 20_000);
      await seesTitle("Dashboard");

      await setMembership(admin, shared, person.userId, "member");
      await open(`${APP_URL}/portal/o/${shared}`);
      await seesTitle("Dashboard");
      await open(`${APP_URL}/portal`);
      expect(await waitForUrlContains("/portal/o/", 20_000)).toBe(`/portal/o/${shared}`);
      expect(own).not.toBe(`/portal/o/${shared}`);
    },
    E2E_TEST_TIMEOUT_MS,
  );

  it(
    "says nothing about an organization of others, not even that it exists",
    async () => {
      await open(`${APP_URL}/portal/o/${shared}`);
      await seesTitle("This organization is not available to you");
      await open(`${APP_URL}/portal/o/${randomUUID()}`);
      await seesTitle("This organization is not available to you");
    },
    E2E_TEST_TIMEOUT_MS,
  );

  it(
    "closes the screen of a person who loses access, and opens again when they come back",
    async () => {
      await setMembership(admin, shared, person.userId, "member");
      await open(`${APP_URL}/portal/o/${shared}`);
      await seesTitle("Dashboard");
      await seesTitle("You no longer have access to Shared", leaveAll);

      await open(`${APP_URL}/portal`);
      await seesTitle("You do not belong to an organization");
      await seesTitle("Dashboard", () => setMembership(admin, shared, person.userId, "member"));
      expect(await waitForUrlContains("/portal/o/", 20_000)).toBe(`/portal/o/${shared}`);
    },
    E2E_TEST_TIMEOUT_MS,
  );
});
