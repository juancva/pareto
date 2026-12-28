import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  click,
  close,
  evalJs,
  open,
  setCookie,
  waitForUrlContains,
} from "./auth/helpers/agent-browser";
import { createAdminClient } from "./auth/helpers/supabase-admin";
import { provisionOAuthFixture, type FixtureHandle } from "./auth/fixtures/oauth-session";
import { createOrganization, setMembership } from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "../utils/suite-address";

const RUN = requireSuiteEnv("E2E");
const APP_URL = suiteAddress("APP_URL");
const E2E_TEST_TIMEOUT_MS = 90_000;

describe.skipIf(!RUN)("The organization in the address (E2E)", () => {
  const admin = createAdminClient();
  let person: FixtureHandle;
  let shared: string;
  let other: string;

  beforeEach(async () => {
    person = await provisionOAuthFixture();
    shared = await createOrganization(admin, "Shared");
    other = await createOrganization(admin, "Other");
    await open(`${APP_URL}/`);
    for (const cookie of person.cookies) {
      await setCookie({ ...cookie, path: "/", sameSite: "Lax" });
    }
  });

  afterEach(async () => {
    await close();
    await person.cleanup();
    await admin.from("organizations").delete().in("id", [shared, other]);
  });

  async function leave(organizationId: string) {
    const { error } = await admin
      .from("organization_members")
      .update({ deleted_at: new Date().toISOString() })
      .match({ user_id: person.userId, organization_id: organizationId });
    if (error) throw new Error(`closing the membership failed: ${error.message}`);
  }

  const seesTitle = (title: string) =>
    expect
      .poll(() => evalJs("document.querySelector('main :is(h1, [role=heading])')?.textContent"), {
        timeout: 20_000,
        interval: 300,
      })
      .toBe(title);

  it(
    "opens legacy and prefixed organization links and returns to the last visit",
    async () => {
      await open(`${APP_URL}/portal`);
      const own = await waitForUrlContains("/portal/o/", 20_000);
      await seesTitle("Dashboard");

      await setMembership(admin, shared, person.userId, "member");
      await open(`${APP_URL}/portal/o/${shared}`);
      await seesTitle("Dashboard");
      await open(`${APP_URL}/portal`);
      expect(await waitForUrlContains("/portal/o/", 20_000)).toBe(`/portal/o/org_${shared}`);
      await seesTitle("Dashboard");
      expect(own).not.toContain(shared);
      await open(`${APP_URL}/portal/o/org_${shared}/organization`);
      await expect
        .poll(() => evalJs("document.querySelector('[data-sidebar=header] button')?.innerText"), {
          timeout: 20_000,
        })
        .toContain("Shared");
    },
    E2E_TEST_TIMEOUT_MS,
  );

  it(
    "keeps the opened organization across links written in every format, on Back and on reload",
    async () => {
      await setMembership(admin, shared, person.userId, "member");
      await setMembership(admin, other, person.userId, "owner");
      const { data } = await admin
        .from("organizations")
        .select("id, public_id")
        .in("id", [shared, other]);
      const shortId = (id: string) => data?.find((row) => row.id === id)?.public_id;
      const showsOrganization = (name: string) =>
        expect
          .poll(() => evalJs("document.querySelector('[data-sidebar=header] button')?.innerText"), {
            timeout: 20_000,
            interval: 300,
          })
          .toContain(name);

      for (const [written, id, name] of [
        [shortId(shared), shared, "Shared"],
        [other, other, "Other"],
        [`org_${shared}`, shared, "Shared"],
        [shortId(other), other, "Other"],
      ]) {
        await open(`${APP_URL}/portal/o/${written}/organization`);
        await showsOrganization(name);
        expect(
          await evalJs(
            "document.querySelector('nav[aria-label=breadcrumb] a')?.getAttribute('href')",
          ),
        ).toBe(`/portal/o/org_${id}`);
      }
      await evalJs("history.back()");
      await showsOrganization("Shared");
      await evalJs("location.reload()");
      await showsOrganization("Shared");
      await open(`${APP_URL}/portal`);
      expect(await waitForUrlContains("/portal/o/", 20_000)).toBe(`/portal/o/org_${shared}`);

      await open(`${APP_URL}/portal/o/org_1111111111111111`);
      await seesTitle("This organization is not available to you");
      await open(`${APP_URL}/portal/o/${shortId(shared).slice(0, -1)}`);
      await seesTitle("Page not found");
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
    "closes the screen of a person who loses access, stays closed on Back, and opens when they return",
    async () => {
      await setMembership(admin, other, person.userId, "member");
      await setMembership(admin, shared, person.userId, "member");
      await open(`${APP_URL}/portal/o/${shared}`);
      await seesTitle("Dashboard");
      await leave(shared);
      await seesTitle("You no longer have access to Shared");

      await click(`main a[href="/portal/o/org_${other}"]`);
      await seesTitle("Dashboard");
      await evalJs("history.back()");
      await waitForUrlContains(shared, 20_000);
      await seesTitle("This organization is not available to you");

      await setMembership(admin, shared, person.userId, "member");
      await seesTitle("Dashboard");
    },
    E2E_TEST_TIMEOUT_MS,
  );

  it(
    "waits on a page of its own with a person who left them all, until someone adds them",
    async () => {
      await setMembership(admin, shared, person.userId, "member");
      await leave(shared);
      await open(`${APP_URL}/portal`);
      await seesTitle("You do not belong to an organization");
      await setMembership(admin, shared, person.userId, "member");
      expect(await waitForUrlContains("/portal/o/", 20_000)).toBe(`/portal/o/org_${shared}`);
    },
    E2E_TEST_TIMEOUT_MS,
  );
});
