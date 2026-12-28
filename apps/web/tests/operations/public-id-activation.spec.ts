import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { MAX_CHUNK_SIZE, createChunks } from "@supabase/ssr";
import { createClient, type Session } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  click,
  clickButton,
  close,
  evalJs,
  fill,
  open,
  setCookie,
  waitForSelector,
  waitForUrlContains,
} from "../e2e/auth/helpers/agent-browser";
import { provisionOAuthFixture, type FixtureHandle } from "../e2e/auth/fixtures/oauth-session";
import { getEmailLink } from "../e2e/auth/helpers/mailpit";
import { createAdminClient, SUPABASE_URL } from "../e2e/auth/helpers/supabase-admin";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import { createOrganization, ownOrganizationId, setMembership } from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { runSqlLocally } from "@/tests/utils/run-sql";
import { suiteAddress } from "../utils/suite-address";

const RUN = requireSuiteEnv("E2E");
const PRIOR_BUILD = RUN ? process.env.PRIOR_BUILD : undefined;
const THIS_BUILD = resolve(__dirname, "../../../..");
const APP_URL = suiteAddress("APP_URL");
const TIMEOUT_MS = 90_000;
const POLL = { timeout: 20_000, interval: 300 };
const NEVER_ISSUED = "user_1111111111111111";
const SWITCHER = "[data-sidebar=header] button";

const oldTab = { session: `activation-${process.pid}-old` };
const staleTab = { session: `activation-${process.pid}-stale` };
const newTab = { session: `activation-${process.pid}-new` };
const guestTab = { session: `activation-${process.pid}-guest` };
type Tab = typeof oldTab;

let server: ChildProcess | undefined;

const answers = () =>
  fetch(`${APP_URL}/login`).then(
    ({ ok }) => ok,
    () => false,
  );

async function stopServing() {
  if (server?.pid) process.kill(-server.pid);
  server = undefined;
  await vi.waitFor(async () => assert(!(await answers()), "the port is still in use"), POLL);
}

const forgetSettings = (root: string) =>
  rmSync(join(root, "apps/web/.next/cache/fetch-cache"), { recursive: true, force: true });

async function serve(root: string) {
  await stopServing();
  forgetSettings(root);
  server = spawn(join(root, "node_modules/.bin/next"), ["start", "-p", new URL(APP_URL).port], {
    cwd: join(root, "apps/web"),
    env: { ...process.env, NODE_ENV: "production" },
    detached: true,
    stdio: "ignore",
  });
  await vi.waitFor(async () => assert(await answers(), "the build did not start"), POLL);
}

if (PRIOR_BUILD) await serve(PRIOR_BUILD);

const operate = (statement: string) => runSqlLocally(`do $$ begin perform ${statement}; end $$`);
const chooseOutput = (output: string) =>
  operate(`identity_private.set_public_id_output('${output}')`);
const fillEverything = () =>
  runSqlLocally(`do $$ begin
    while identity_private.fill_profile_public_ids() + identity_private.fill_organization_public_ids() > 0
    loop null; end loop;
  end $$`);

const sessionOf = ({ cookies }: FixtureHandle): Session => {
  const encoded = cookies.map(({ value }) => value).join("");
  return JSON.parse(Buffer.from(encoded.replace("base64-", ""), "base64url").toString("utf8"));
};

describe.skipIf(!PRIOR_BUILD)("Turning the short IDs on and off under open tabs", () => {
  const service = createAdminClient();
  let ada: FixtureHandle;
  let decoy: FixtureHandle;
  let newcomer: FixtureHandle;
  let acme: string;
  let other: string;
  let foreign: string;
  let alias: Record<string, string>;
  let generator: string;
  let retired: string;
  const guest = `guest-${randomUUID()}@example.com`;

  const text = (selector: string, tab: Tab) =>
    evalJs(`document.querySelector(${JSON.stringify(selector)})?.innerText ?? ''`, tab);
  const shows = (selector: string, tab: Tab) => expect.poll(() => text(selector, tab), POLL);
  const address = (tab: Tab) => evalJs("location.pathname", tab);
  const hrefs = (tab: Tab) =>
    evalJs(
      `JSON.stringify([...document.querySelectorAll('[data-sidebar=content] a, nav[aria-label=breadcrumb] a')]
        .map((link) => link.getAttribute('href')).filter((href) => href.startsWith('/portal/o/')))`,
      tab,
    ).then((list) => JSON.parse(list) as string[]);
  const followSidebar = (name: string, tab: Tab) =>
    evalJs(
      `[...document.querySelectorAll('[data-sidebar=content] a')].find((link) => link.textContent === '${name}').click()`,
      tab,
    );
  const goInside = (path: string, tab: Tab) => evalJs(`window.next.router.push('${path}')`, tab);
  const signIn = async (person: FixtureHandle, tab: Tab) => {
    await open(`${APP_URL}/`, tab);
    for (const cookie of person.cookies) {
      await setCookie({ ...cookie, path: "/", sameSite: "Lax" }, tab);
    }
  };
  const asPerson = (person: FixtureHandle) => {
    const token = sessionOf(person).access_token;
    return createClient(SUPABASE_URL, process.env.SUPABASE_PUBLISHABLE_KEY ?? "", {
      accessToken: async () => token,
    });
  };
  const invite = async (person: FixtureHandle, organization_id: string, email: string) => {
    const { data, error } = await asPerson(person).functions.invoke(
      "send-organization-invitation",
      { body: { organization_id, email, org_role: "member" } },
    );
    return error ? { status: error.context.status } : { status: 200, ...data.data };
  };

  beforeAll(async () => {
    fillEverything();
    ada = await provisionOAuthFixture({ appRole: "admin" });
    decoy = await provisionOAuthFixture();
    newcomer = await provisionOAuthFixture();
    acme = await createOrganization(service, "Acme");
    other = await createOrganization(service, "Other");
    foreign = await createOrganization(service, "Foreign");
    await setMembership(service, acme, ada.userId, "owner");
    await setMembership(service, other, ada.userId, "member");
    const organizations = await service
      .from("organizations")
      .select("id, public_id")
      .in("id", [acme, other, foreign]);
    const profiles = await service
      .from("profiles")
      .select("id, public_id")
      .in("id", [ada.userId, decoy.userId]);
    alias = Object.fromEntries(
      [...(organizations.data ?? []), ...(profiles.data ?? [])].map((row) => [
        row.id,
        row.public_id,
      ]),
    );
    const named = { first_name: alias[ada.userId], last_name: ada.userId };
    await service.from("profiles").update(named).eq("id", decoy.userId);
    const erased = await provisionOAuthFixture();
    const { data } = await service
      .from("profiles")
      .select("public_id")
      .eq("id", erased.userId)
      .single();
    retired = data?.public_id;
    expect(retired).toMatch(/^user_/);
    await erased.cleanup();
    generator = runSqlLocally(
      "select pg_get_functiondef('identity_private.new_public_id(text)'::regprocedure)",
    );
  }, TIMEOUT_MS);

  afterAll(async () => {
    if (generator) runSqlLocally(generator);
    runSqlLocally("delete from public.app_settings where key like 'public\\_id\\_%'");
    fillEverything();
    for (const tab of [oldTab, staleTab, newTab, guestTab]) await close(tab);
    await stopServing();
    forgetSettings(THIS_BUILD);
    const { data } = await service.from("profiles").select("id").eq("email", guest);
    await deleteTestColleagues(service, [
      ada.userId,
      decoy.userId,
      newcomer.userId,
      ...(data ?? []).map(({ id }) => id),
    ]);
    await service.from("organizations").delete().in("id", [acme, other, foreign]);
  }, TIMEOUT_MS);

  it(
    "keeps a tab of the previous build working when the new build turns the short IDs on",
    async () => {
      await signIn(ada, oldTab);
      await open(`${APP_URL}/portal/o/org_${acme}/organization`, oldTab);
      await shows(SWITCHER, oldTab).toContain("Acme");
      await evalJs("window.fromThePreviousBuild = true", oldTab);

      await setMembership(service, acme, newcomer.userId, "admin");
      await signIn(newcomer, staleTab);
      await open(`${APP_URL}/portal/o/org_${acme}/organization`, staleTab);
      await shows("main", staleTab).toContain("Invite a person");
      await evalJs("window.fromThePreviousBuild = true", staleTab);

      await serve(THIS_BUILD);
      chooseOutput("compact");
      await fill("#organization-name", "Acme Labs", oldTab);
      await click("form:has(#organization-name) button[type=submit]", oldTab);
      await shows(SWITCHER, oldTab).toContain("Acme Labs");

      await goInside("/portal", oldTab);
      await waitForUrlContains("/portal/o/", 20_000, 400, oldTab);
      await expect
        .poll(() => evalJs("String(window.fromThePreviousBuild)", oldTab), POLL)
        .toBe("undefined");
      expect(await address(oldTab)).toBe(`/portal/o/${alias[acme]}`);
      await shows(SWITCHER, oldTab).toContain("Acme Labs");
    },
    TIMEOUT_MS,
  );

  it(
    "writes only short links, and follows them across organizations, a session refresh and a reload",
    async () => {
      await signIn(ada, newTab);
      await open(`${APP_URL}/portal/o/org_${other}/organization`, newTab);
      await shows(SWITCHER, newTab).toContain("Other");
      const root = `/portal/o/${alias[other]}`;
      expect(new Set(await hrefs(newTab))).toEqual(new Set([root, `${root}/organization`]));

      await followSidebar("Dashboard", newTab);
      await waitForUrlContains(root, 20_000, 400, newTab);
      await click(SWITCHER, newTab);
      const toAcme = `[role=menuitem][href="/portal/o/${alias[acme]}"]`;
      await waitForSelector(toAcme, 20_000, newTab);
      await click(toAcme, newTab);
      await shows(SWITCHER, newTab).toContain("Acme Labs");

      const refreshes = () =>
        Number(
          runSqlLocally(
            `select count(*) from auth.refresh_tokens where user_id = '${ada.userId}' and parent is not null`,
          ),
        );
      expect(refreshes()).toBe(0);
      const expired = { ...sessionOf(ada), expires_at: 1, expires_in: 0 };
      const value = `base64-${Buffer.from(JSON.stringify(expired)).toString("base64url")}`;
      for (const chunk of createChunks(ada.cookieName, value, MAX_CHUNK_SIZE)) {
        await setCookie({ ...chunk, domain: "localhost", path: "/", sameSite: "Lax" }, newTab);
      }
      await open(`${APP_URL}/portal`, newTab);
      expect(await waitForUrlContains("/portal/o/", 20_000, 400, newTab)).toBe(
        `/portal/o/${alias[acme]}`,
      );
      expect(refreshes()).toBeGreaterThan(0);
      await evalJs("location.reload()", newTab);
      await shows(SWITCHER, newTab).toContain("Acme Labs");
    },
    TIMEOUT_MS,
  );

  it(
    "opens nothing for a foreign, unknown, damaged or wrong-type short ID",
    async () => {
      for (const id of [alias[foreign], "org_1111111111111111"]) {
        await open(`${APP_URL}/portal/o/${id}`, newTab);
        await shows("main", newTab).toContain("This organization is not available to you");
      }
      for (const id of [alias[acme]?.slice(0, -1), alias[ada.userId]]) {
        await open(`${APP_URL}/portal/o/${id}`, newTab);
        await shows("main", newTab).toContain("Page not found");
      }
    },
    TIMEOUT_MS,
  );

  it(
    "finds one person by short ID, beside another whose name contains it, and their audit entries",
    async () => {
      await open(`${APP_URL}/admin/users?search=${alias[ada.userId]}`, newTab);
      const emails = () =>
        evalJs(
          "JSON.stringify([...document.querySelectorAll('tbody tr')].map((row) => row.innerText.match(/oauth-fixture-\\S+/)?.[0]))",
          newTab,
        );
      await expect.poll(emails, POLL).toBe(JSON.stringify([sessionOf(ada).user.email]));

      for (const query of [`user-id=${alias[ada.userId]}`, `search=${alias[ada.userId]}`]) {
        await open(`${APP_URL}/admin/audit-logs?${query}`, newTab);
        await shows("tbody", newTab).toContain(sessionOf(ada).user.email ?? "");
        expect(await text("tbody", newTab)).not.toContain(sessionOf(decoy).user.email);
      }
      for (const query of [
        `user-id=${retired}`,
        `search=${retired}`,
        `user-id=${NEVER_ISSUED}`,
        "user-id=user_x",
      ]) {
        await open(`${APP_URL}/admin/audit-logs?${query}`, newTab);
        await shows("main", newTab).toContain("This ID is not available");
      }
    },
    TIMEOUT_MS,
  );

  it(
    "brings an invited person to the short address of the organization",
    async () => {
      const since = new Date();
      expect(await invite(ada, alias[acme] ?? "", guest)).toMatchObject({
        status: 200,
        organization_id: alias[acme],
      });
      const link = await getEmailLink(guest, {
        since,
        linkPattern: /https?:\/\/[^"\s]+\/invitation\?token=[0-9a-f]+/,
      });
      const password = "Password123!";
      await service.auth.admin.createUser({ email: guest, password, email_confirm: true });
      await open(link, guestTab);
      await waitForSelector("input[name=password]", 20_000, guestTab);
      await fill("input[name=email]", guest, guestTab);
      await fill("input[name=password]", password, guestTab);
      await click("button[type=submit]", guestTab);
      await shows("main", guestTab).toContain("Join Acme Labs");
      await clickButton("Accept invitation", guestTab);
      expect(await waitForUrlContains("/portal/o/", 20_000, 400, guestTab)).toBe(
        `/portal/o/${alias[acme]}`,
      );
    },
    TIMEOUT_MS,
  );

  it(
    "goes back to native UUIDs without the generator, under tabs that hold short links",
    async () => {
      await open(`${APP_URL}/portal/o/${alias[acme]}/organization`, newTab);
      await shows(SWITCHER, newTab).toContain("Acme Labs");
      chooseOutput("uuid");
      runSqlLocally(
        generator.replace("extensions.gen_random_bytes", "extensions.missing_random_bytes"),
      );
      await serve(THIS_BUILD);

      await followSidebar("Dashboard", newTab);
      await expect.poll(() => address(newTab), POLL).toBe(`/portal/o/${alias[acme]}`);
      await shows(SWITCHER, newTab).toContain("Acme Labs");
      await open(`${APP_URL}/portal/o/${alias[acme]}/organization`, newTab);
      await shows(SWITCHER, newTab).toContain("Acme Labs");
      expect(new Set(await hrefs(newTab))).toEqual(
        new Set([`/portal/o/${acme}`, `/portal/o/${acme}/organization`]),
      );
      expect(await invite(ada, alias[acme] ?? "", `x-${guest}`)).toMatchObject({
        organization_id: acme,
      });

      const late = await provisionOAuthFixture();
      try {
        await signIn(late, guestTab);
        await open(`${APP_URL}/portal`, guestTab);
        const own = await waitForUrlContains("/portal/o/", 20_000, 400, guestTab);
        expect(own).toBe(`/portal/o/${await ownOrganizationId(asPerson(late))}`);
        await shows(SWITCHER, guestTab).toContain("Owner");
        await open(`${APP_URL}/portal/o/${alias[acme]}`, guestTab);
        await shows("main", guestTab).toContain("This organization is not available to you");
      } finally {
        await late.cleanup();
      }
      runSqlLocally(generator);
      fillEverything();
    },
    TIMEOUT_MS,
  );

  it(
    "stops the reads and the writes of a person who loses access, whichever ID they hold",
    async () => {
      const stillOpen = () => evalJs("String(window.fromThePreviousBuild)", staleTab);
      expect(await stillOpen()).toBe("true");
      const invited = `z-${guest}`;
      await clickButton("Invite a person", staleTab);
      await waitForSelector("[role=dialog] input[type=email]", 20_000, staleTab);
      await fill("[role=dialog] input[type=email]", invited, staleTab);
      await clickButton("Send invitation", staleTab);
      await shows("main", staleTab).toContain(invited);

      await signIn(newcomer, guestTab);
      await open(`${APP_URL}/portal/o/${alias[acme]}/organization`, guestTab);
      await shows("main", guestTab).toContain("Invite a person");
      const { error } = await service
        .from("organization_members")
        .update({ deleted_at: new Date().toISOString() })
        .match({ user_id: newcomer.userId, organization_id: acme });
      expect(error).toBeNull();
      for (const tab of [guestTab, staleTab]) {
        await shows("main", tab).toContain("You no longer have access to Acme Labs");
        expect(await text("main", tab)).not.toContain(invited);
      }
      expect(await stillOpen()).toBe("true");

      const holder = asPerson(newcomer);
      for (const p of [{ p_id: acme }, { p_public_id: alias[acme] }]) {
        const { data, error: refused } = await holder.rpc("find_my_organization", p);
        expect([data, refused]).toEqual([null, null]);
      }
      const renamed = await holder.rpc("update_organization_name", {
        p_org_id: acme,
        p_name: "Taken over",
      });
      expect(renamed.error?.code).toBe("42501");
      const email = `y-${guest}`;
      for (const id of [acme, `org_${acme}`, alias[acme] ?? ""]) {
        expect(await invite(newcomer, id, email)).toEqual({ status: 403 });
      }
      const saved = await service.from("organizations").select("name").eq("id", acme).single();
      expect(saved.data).toEqual({ name: "Acme Labs" });
      const sent = await service.from("organization_invitations").select("id").eq("email", email);
      expect(sent.data).toEqual([]);
    },
    TIMEOUT_MS,
  );

  it(
    "leaves the IDs of files and invitations as they were",
    async () => {
      for (const output of ["uuid", "compact", "prefixed_uuid"]) {
        chooseOutput(output);
        const { data } = await asPerson(ada).functions.invoke("storage-create-upload-url", {
          body: {
            bucket: "files",
            fileName: "a.pdf",
            mimeType: "application/pdf",
            fileSize: 4,
            entityType: "documents",
          },
        });
        expect(data.data.fileId).toMatch(/^file_[0-9a-f-]{36}$/);
      }
    },
    TIMEOUT_MS,
  );

  it(
    "shows no organization by mistake when the previous build comes back over a short link",
    async () => {
      await open(`${APP_URL}/portal/o/${alias[acme]}/organization`, newTab);
      await shows(SWITCHER, newTab).toContain("Acme Labs");
      chooseOutput("prefixed_uuid");
      if (PRIOR_BUILD) await serve(PRIOR_BUILD);
      await open(`${APP_URL}/portal/o/${alias[acme]}/organization`, newTab);
      await shows("main", newTab).toContain("Page not found");
      await open(`${APP_URL}/portal`, newTab);
      expect(await waitForUrlContains("/portal/o/", 20_000, 400, newTab)).toBe(
        `/portal/o/org_${acme}`,
      );
      await shows(SWITCHER, newTab).toContain("Acme Labs");
    },
    TIMEOUT_MS,
  );
});
