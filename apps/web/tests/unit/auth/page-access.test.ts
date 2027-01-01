// @vitest-environment node

import { readdirSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import "../../utils/request-without-session";
import { RAW_PROFILE } from "../../utils/raw-profile";

const APP = join(__dirname, "../../../app/(app)");
const ADMIN = "admin/";
const PROFILE_READ = "/rest/v1/rpc/get_my_profile";

const LOADS_NO_ADMIN_DATA: Record<string, string> = {
  "admin/page.tsx": "it only redirects to the dashboard",
  "admin/account/[[...tab]]/page.tsx": "it shows the caller's own account, as /portal/account does",
};
const LOADS_NOTHING: Record<string, string> = {
  "[...not-found]/page.tsx": "it only answers 404",
  "admin/page.tsx": "it only redirects to the dashboard",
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
for (const file of readdirSync(APP, { recursive: true, encoding: "utf8" })) {
  if (!/(^|\/)page\.[jt]sx?$/.test(file)) continue;
  const { default: page, generateMetadata }: PageModule = await import(join(APP, file));
  pages.set(file, page);
  if (generateMetadata) metadata.set(file, generateMetadata);
}

const adminPages = [...pages].filter(([file]) => file.startsWith(ADMIN));

let requests: string[];

function signInAs(app_role: "standard" | "admin", is_active = true) {
  requests = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const { pathname } = new URL(input instanceof Request ? input.url : input);
    requests.push(pathname);
    return Response.json(pathname === PROFILE_READ ? { ...RAW_PROFILE, app_role, is_active } : []);
  });
}

async function open(page: Page): Promise<string> {
  try {
    await page({
      params: Promise.resolve({
        key: "reset_password",
        tab: ["profile"],
        organizationId: "missing",
      }),
      searchParams: Promise.resolve({}),
    });
    return "rendered";
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

describe("access to admin pages", () => {
  beforeEach(() => signInAs("standard"));

  it("finds the admin pages", () => {
    expect([...pages.keys()]).toContain("admin/users/page.tsx");
  });

  it("keeps no exception for a page that is gone", () => {
    expect(Object.keys(LOADS_NO_ADMIN_DATA).filter((file) => !pages.has(file))).toEqual([]);
  });

  it.each(adminPages.filter(([file]) => !(file in LOADS_NO_ADMIN_DATA)))(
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
    const outcome = await open(pages.get("admin/page.tsx")!);
    expect({ outcome, requests }).toEqual({
      outcome: "redirect to /admin/dashboard",
      requests: [],
    });
  });

  it("finds the pages that build their metadata", () => {
    expect([...metadata.keys()]).toContain("admin/settings/[[...tab]]/page.tsx");
  });

  it.each([...metadata].filter(([file]) => file.startsWith(ADMIN)))(
    "the metadata of %s asks for nothing but the profile when a member opens it",
    async (file, generateMetadata) => {
      await open(generateMetadata);
      expect(
        requests.filter((path) => path !== PROFILE_READ),
        `Next.js runs generateMetadata of ${file} even when the page refuses. Start it with: await requireRole("admin").`,
      ).toEqual([]);
    },
  );

  it("sees the queries of a page that an admin opens", async () => {
    signInAs("admin");
    await open(pages.get("admin/users/page.tsx")!);
    expect(requests).toContain("/rest/v1/rpc/get_admin_users");
  });
});

describe("access to every page behind the login", () => {
  beforeEach(() => signInAs("standard", false));

  it("finds the pages of the portal", () => {
    expect([...pages.keys()]).toContain("portal/o/[organizationId]/organization/page.tsx");
  });

  it("keeps no exception for a page that is gone", () => {
    expect(Object.keys(LOADS_NOTHING).filter((file) => !pages.has(file))).toEqual([]);
  });

  it.each([...pages].filter(([file]) => !(file in LOADS_NOTHING)))(
    "%s sends a deactivated person away before any query",
    async (file, page) => {
      const outcome = await open(page);
      expect(
        { outcome, requests },
        `Start ${file} with: await requireActiveUser(). A layout or proxy.ts does not stop the page. If it loads nothing, add it to LOADS_NOTHING with the reason.`,
      ).toEqual({
        outcome: expect.stringMatching(/^redirect to \/login\?.*deactivated/),
        requests: [PROFILE_READ],
      });
    },
  );

  it.each([...metadata])(
    "the metadata of %s asks for nothing but the profile when a deactivated person opens it",
    async (file, generateMetadata) => {
      await open(generateMetadata);
      expect(
        requests.filter((path) => path !== PROFILE_READ),
        `Next.js runs generateMetadata of ${file} even when the page refuses. Start it with: await requireActiveUser().`,
      ).toEqual([]);
    },
  );
});
