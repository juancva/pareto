import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { OrgRole } from "@repo/types/auth";
import {
  click,
  clickButton,
  close,
  evalJs,
  fill,
  newTab,
  open,
  setCookie,
  switchTab,
  waitForHydration,
  waitForSelector,
  waitForUrlContains,
} from "./auth/helpers/agent-browser";
import { provisionOAuthFixture, type FixtureHandle } from "./auth/fixtures/oauth-session";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import {
  createOrganization,
  orgRoleOf,
  publicIdOf,
  setMembership,
} from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "../utils/suite-address";
import { serviceClient } from "@/tests/utils/suite-clients";

const RUN = requireSuiteEnv("E2E");
const APP_URL = suiteAddress("APP_URL");
const E2E_TEST_TIMEOUT_MS = 120_000;

describe.skipIf(!RUN)("The page of an organization (E2E)", () => {
  const admin = serviceClient();
  let person: FixtureHandle;
  let colleague: FixtureHandle;
  let acme: string;
  let northwind: string;
  let acmePublicId: string;
  let northwindPublicId: string;

  beforeEach(async () => {
    person = await provisionOAuthFixture();
    colleague = await provisionOAuthFixture();
    acme = await createOrganization(admin, "Acme");
    northwind = await createOrganization(admin, "Northwind");
    acmePublicId = await publicIdOf(admin, "organizations", acme);
    northwindPublicId = await publicIdOf(admin, "organizations", northwind);
    await open(`${APP_URL}/`);
    for (const cookie of person.cookies) {
      await setCookie({ ...cookie, path: "/", sameSite: "Lax" });
    }
  });

  afterEach(async () => {
    await close();
    await deleteTestColleagues(admin, [person.userId, colleague.userId]);
    await admin.from("organizations").delete().in("id", [acme, northwind]);
  });

  const join = (organizationId: string, { userId }: FixtureHandle, role: OrgRole) =>
    setMembership(admin, organizationId, userId, role);

  const openAcme = () => open(`${APP_URL}/portal/o/${acmePublicId}/organization`);

  const shows = (selector: string) =>
    expect.poll(() => evalJs(`document.querySelector(${JSON.stringify(selector)})?.innerText`), {
      timeout: 20_000,
      interval: 300,
    });

  const SWITCHER = "[data-sidebar=header] button";

  it(
    "switches organization from the sidebar, and leaves the other tab where it was",
    async () => {
      await join(acme, person, "owner");
      await join(northwind, person, "member");
      await openAcme();
      await shows(SWITCHER).toContain("Acme\nOwner");

      await newTab(`${APP_URL}/portal/o/${acmePublicId}`);
      await waitForHydration(SWITCHER);
      await click(SWITCHER);
      await waitForSelector(`[role=menuitem][href$="${northwindPublicId}"]`);
      await click(`[role=menuitem][href$="${northwindPublicId}"]`);
      await waitForUrlContains(northwindPublicId, 20_000);
      await shows(SWITCHER).toContain("Northwind\nMember");

      await switchTab("t1");
      expect(await evalJs("location.pathname")).toBe(`/portal/o/${acmePublicId}/organization`);
      await shows(SWITCHER).toContain("Acme\nOwner");
    },
    E2E_TEST_TIMEOUT_MS,
  );

  it(
    "arrives from the server already drawn, with the organization in the sidebar",
    async () => {
      await join(acme, person, "owner");
      await openAcme();
      await shows("main").toContain("Invite a person");
      const drawnByServer = await evalJs(`fetch(location.href)
        .then((reply) => reply.text())
        .then((html) => new DOMParser().parseFromString(html, "text/html"))
        .then((page) => {
          page.querySelectorAll("script").forEach((script) => script.remove());
          return page.body.textContent;
        })`);
      expect(drawnByServer).toContain("Invite a person");
      expect(drawnByServer).toContain("AcmeOwner");
    },
    E2E_TEST_TIMEOUT_MS,
  );

  it(
    "follows a role and a name that someone else changes, without a reload",
    async () => {
      await join(acme, colleague, "owner");
      await join(acme, person, "member");
      await openAcme();
      await shows("main").toContain("(you)");
      await shows("main").not.toContain("Invite a person");

      await join(acme, person, "admin");
      await shows("main").toContain("Invite a person");
      await admin.from("organizations").update({ name: "Acme Labs" }).eq("id", acme);
      await shows(SWITCHER).toContain("Acme Labs\nAdmin");

      await join(acme, person, "member");
      await shows("main").not.toContain("Invite a person");
    },
    E2E_TEST_TIMEOUT_MS,
  );

  it(
    "invites a person, and lets an owner leave once there is another one",
    async () => {
      await join(acme, person, "owner");
      const guest = `guest-${acme}@example.test`;
      await openAcme();
      await shows("main").toContain("Invite a person");
      await waitForHydration("main button");
      await clickButton("Invite a person");
      await waitForSelector("[role=dialog] input[type=email]");
      await fill("[role=dialog] input[type=email]", guest);
      await clickButton("Send invitation");
      await expect
        .poll(() => evalJs("document.querySelector('[role=dialog]') === null"), {
          timeout: 20_000,
          interval: 300,
        })
        .toBe("true");
      await click("[role=tab][id$=pending]");
      await shows("main").toContain(guest);

      await clickButton("Leave organization");
      await waitForSelector("[role=alertdialog]");
      await clickButton("Leave");
      await shows("[role=alertdialog]").toContain("needs an active owner");
      expect(await orgRoleOf(admin, acme, person.userId)).toBe("owner");

      await join(acme, colleague, "owner");
      await clickButton("Leave");
      await waitForUrlContains("/portal/", 20_000);
      await expect
        .poll(() => evalJs("location.pathname"), { timeout: 20_000, interval: 300 })
        .not.toContain(acmePublicId);
      expect(await orgRoleOf(admin, acme, person.userId)).toBeNull();
    },
    E2E_TEST_TIMEOUT_MS,
  );
});
