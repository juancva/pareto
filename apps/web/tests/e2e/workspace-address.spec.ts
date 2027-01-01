import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  click,
  close,
  evalJs,
  open,
  readDocumentCookie,
  setCookie,
  waitForUrlContains,
} from "./auth/helpers/agent-browser";
import { LAST_WORKSPACE_COOKIE } from "@/lib/workspaces/last-visited";
import { provisionOAuthFixture, type FixtureHandle } from "./auth/fixtures/oauth-session";
import { createWorkspace, publicIdOf, setMembership } from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "../utils/suite-address";
import { serviceClient } from "@/tests/utils/suite-clients";

const RUN = requireSuiteEnv("E2E");
const APP_URL = suiteAddress("APP_URL");
const E2E_TEST_TIMEOUT_MS = 90_000;

describe.skipIf(!RUN)("The workspace in the address (E2E)", () => {
  const admin = serviceClient();
  let person: FixtureHandle;
  let shared: string;
  let other: string;
  let sharedPublicId: string;
  let otherPublicId: string;

  beforeEach(async () => {
    person = await provisionOAuthFixture();
    shared = await createWorkspace(admin, "Shared");
    other = await createWorkspace(admin, "Other");
    sharedPublicId = await publicIdOf(admin, "workspaces", shared);
    otherPublicId = await publicIdOf(admin, "workspaces", other);
    await open(`${APP_URL}/`);
    for (const cookie of person.cookies) {
      await setCookie({ ...cookie, path: "/", sameSite: "Lax" });
    }
  });

  afterEach(async () => {
    await close();
    await person.cleanup();
    await admin.from("workspaces").delete().in("id", [shared, other]);
  });

  async function leave(workspaceId: string) {
    const { error } = await admin
      .from("workspace_members")
      .update({ deleted_at: new Date().toISOString() })
      .match({ user_id: person.userId, workspace_id: workspaceId });
    if (error) throw new Error(`closing the membership failed: ${error.message}`);
  }

  const seesTitle = (title: string) =>
    expect
      .poll(() => evalJs("document.querySelector('main :is(h1, [role=heading])')?.textContent"), {
        timeout: 20_000,
        interval: 300,
      })
      .toBe(title);

  const remembersTheVisit = (publicId: string) =>
    expect
      .poll(() => readDocumentCookie(), { timeout: 20_000, interval: 300 })
      .toContain(`${LAST_WORKSPACE_COOKIE}=${publicId}`);

  it(
    "opens an own workspace first, then keeps the last one visited across links, on Back and on reload",
    async () => {
      await open(`${APP_URL}/portal`);
      const own = await waitForUrlContains("/portal/w/", 20_000);
      expect([sharedPublicId, otherPublicId]).not.toContain(own.split("/").at(-1));

      await setMembership(admin, shared, person.userId, "member");
      await setMembership(admin, other, person.userId, "owner");
      const showsWorkspace = (name: string) =>
        expect
          .poll(() => evalJs("document.querySelector('[data-sidebar=header] button')?.innerText"), {
            timeout: 20_000,
            interval: 300,
          })
          .toContain(name);

      for (const [publicId, name] of [
        [sharedPublicId, "Shared"],
        [otherPublicId, "Other"],
      ] as const) {
        await open(`${APP_URL}/portal/w/${publicId}/workspace`);
        await showsWorkspace(name);
        await expect
          .poll(
            () =>
              evalJs(
                "document.querySelector('nav[aria-label=breadcrumb] a')?.getAttribute('href')",
              ),
            { timeout: 20_000, interval: 300 },
          )
          .toBe(`/portal/w/${publicId}`);
      }
      await evalJs("history.back()");
      await showsWorkspace("Shared");
      await evalJs("location.reload()");
      await showsWorkspace("Shared");
      await remembersTheVisit(sharedPublicId);
      await open(`${APP_URL}/portal`);
      expect(await waitForUrlContains("/portal/w/", 20_000)).toBe(`/portal/w/${sharedPublicId}`);

      for (const damaged of [sharedPublicId.slice(0, -1), shared]) {
        await open(`${APP_URL}/portal/w/${damaged}`);
        await seesTitle("Page not found");
      }
    },
    E2E_TEST_TIMEOUT_MS,
  );

  it(
    "says nothing about a workspace of others, not even that it exists",
    async () => {
      await open(`${APP_URL}/portal/w/${sharedPublicId}`);
      await seesTitle("This workspace is not available to you");
      await open(`${APP_URL}/portal/w/ws_1111111111111111`);
      await seesTitle("This workspace is not available to you");
    },
    E2E_TEST_TIMEOUT_MS,
  );

  it(
    "closes the screen of a person who loses access, stays closed on Back, and opens when they return",
    async () => {
      await setMembership(admin, other, person.userId, "member");
      await setMembership(admin, shared, person.userId, "member");
      await open(`${APP_URL}/portal/w/${sharedPublicId}`);
      await seesTitle("Dashboard");
      await leave(shared);
      await seesTitle("You no longer have access to Shared");

      await click(`main a[href="/portal/w/${otherPublicId}"]`);
      await seesTitle("Dashboard");
      await evalJs("history.back()");
      await waitForUrlContains(sharedPublicId, 20_000);
      await seesTitle("This workspace is not available to you");

      await setMembership(admin, shared, person.userId, "member");
      await seesTitle("Dashboard");
    },
    E2E_TEST_TIMEOUT_MS,
  );
});
