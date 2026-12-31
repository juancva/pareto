// @vitest-environment node

import { readdirSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import "../../utils/request-without-session";
import { RAW_PROFILE } from "../../utils/raw-profile";

const ADMIN = join(__dirname, "../../../app/(app)/admin");
const PROFILE_READ = "/rest/v1/rpc/get_my_profile";

const LOADS_NO_ADMIN_DATA: Record<string, string> = {
  "page.tsx": "it only redirects to the dashboard",
  "account/[[...tab]]/page.tsx": "it shows the caller's own account, as /portal/account does",
};

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect to ${url}`);
  },
  notFound: () => {
    throw new Error("not found");
  },
}));
vi.mock("next/cache", () => ({ unstable_cache: (read: unknown) => read }));
vi.mock("@/lib/logging", () => ({ logError: vi.fn(), logAudit: vi.fn() }));

type Page = (props: {
  params: Promise<Record<string, string | string[]>>;
  searchParams: Promise<Record<string, string>>;
}) => Promise<unknown>;
type PageModule = { default: Page; generateMetadata?: Page };

const pages = new Map<string, Page>();
const metadata = new Map<string, Page>();
for (const file of readdirSync(ADMIN, { recursive: true, encoding: "utf8" })) {
  if (!/(^|\/)page\.[jt]sx?$/.test(file)) continue;
  const { default: page, generateMetadata }: PageModule = await import(join(ADMIN, file));
  pages.set(file, page);
  if (generateMetadata) metadata.set(file, generateMetadata);
}

let requests: string[];

function signInAs(app_role: "standard" | "admin") {
  requests = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const { pathname } = new URL(input instanceof Request ? input.url : input);
    requests.push(pathname);
    return Response.json(pathname === PROFILE_READ ? { ...RAW_PROFILE, app_role } : []);
  });
}

async function open(page: Page): Promise<string> {
  try {
    await page({ params: Promise.resolve({}), searchParams: Promise.resolve({}) });
    return "rendered";
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

describe("access to admin pages", () => {
  beforeEach(() => signInAs("standard"));

  it("finds the admin pages", () => {
    expect([...pages.keys()]).toContain("users/page.tsx");
  });

  it("keeps no exception for a page that is gone", () => {
    expect(Object.keys(LOADS_NO_ADMIN_DATA).filter((file) => !pages.has(file))).toEqual([]);
  });

  it.each([...pages].filter(([file]) => !(file in LOADS_NO_ADMIN_DATA)))(
    "%s sends a member away before any query, because the layout does not stop the page",
    async (file, page) => {
      const outcome = await open(page);
      expect(
        { outcome, requests },
        `Start ${file} with: await requireRole("admin"). If it loads no admin data, add it to LOADS_NO_ADMIN_DATA with the reason.`,
      ).toEqual({ outcome: "redirect to /portal", requests: [PROFILE_READ] });
    },
  );

  it("sends the admin root to the dashboard without any request", async () => {
    const outcome = await open(pages.get("page.tsx")!);
    expect({ outcome, requests }).toEqual({
      outcome: "redirect to /admin/dashboard",
      requests: [],
    });
  });

  it("finds the pages that build their metadata", () => {
    expect([...metadata.keys()]).toContain("settings/[[...tab]]/page.tsx");
  });

  it.each([...metadata])(
    "the metadata of %s asks for nothing but the profile when a member opens it",
    async (file, generateMetadata) => {
      await open(generateMetadata);
      expect(
        requests.filter((path) => path !== PROFILE_READ),
        `Next.js runs generateMetadata of ${file} even when the page refuses. Start it with: await requireRole("admin").`,
      ).toEqual([]);
    },
  );

  it.each([
    ["general", "get_app_settings"],
    ["legal", "get_all_legal_pages"],
  ])("loads only the active settings tab for %s", async (tab, rpc) => {
    signInAs("admin");
    await pages.get("settings/[[...tab]]/page.tsx")!({
      params: Promise.resolve({ tab: [tab] }),
      searchParams: Promise.resolve({}),
    });
    expect(
      requests.filter(
        (path) => path !== PROFILE_READ && path !== "/rest/v1/rpc/get_public_app_settings",
      ),
    ).toEqual([`/rest/v1/rpc/${rpc}`]);
  });

  it("names the tab of an email as its heading, with the name that an admin saved", async () => {
    signInAs("admin");
    const saved = {
      template_key: "reset_password",
      version: 1,
      name: "Forgotten key",
      subject: null,
      body: null,
      button_label: null,
      button_url: null,
      published_at: "2026-12-30T10:00:00Z",
      published_by_name: null,
    };
    const answer = globalThis.fetch;
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
      const { pathname } = new URL(input instanceof Request ? input.url : input);
      return pathname.endsWith("/get_email_templates") ? Response.json([saved]) : answer(input);
    });
    const titleOf = (key: string) =>
      metadata.get("emails/[key]/page.tsx")!({
        params: Promise.resolve({ key }),
        searchParams: Promise.resolve({}),
      });
    expect(await titleOf("reset_password")).toEqual({ title: "Emails – Forgotten key" });
    expect(await titleOf("welcome")).toEqual({ title: "Emails – Welcome" });
    expect(await titleOf("unknown")).toEqual({ title: "Emails" });
  });

  it("has no settings page below a tab", async () => {
    signInAs("admin");
    const outcome = await pages.get("settings/[[...tab]]/page.tsx")!({
      params: Promise.resolve({ tab: ["legal", "typo"] }),
      searchParams: Promise.resolve({}),
    }).catch((error: Error) => error.message);
    expect(outcome).toBe("not found");
  });

  it("sees the queries of a page that an admin opens", async () => {
    signInAs("admin");
    await open(pages.get("users/page.tsx")!);
    expect(requests).toContain("/rest/v1/rpc/get_admin_users");
  });
});
