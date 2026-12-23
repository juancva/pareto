// @vitest-environment node

import { readdirSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { RAW_PROFILE } from "../../utils/raw-profile";

const ADMIN = join(__dirname, "../../../app/(app)/admin");
const PROFILE_READ = "/rest/v1/rpc/get_my_profile";

const LOADS_NO_ADMIN_DATA: Record<string, string> = {
  "page.tsx": "it only redirects to the dashboard",
  "dashboard/page.tsx": "it shows fixed text",
  "account/[[...tab]]/page.tsx": "it shows the caller's own account, as /portal/account does",
};

vi.mock("next/headers", () => ({
  cookies: async () => ({ getAll: () => [], get: () => undefined, set: () => undefined }),
  headers: async () => new Headers(),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect to ${url}`);
  },
  notFound: () => {
    throw new Error("not found");
  },
  useRouter: vi.fn(),
  usePathname: vi.fn(),
  useSearchParams: vi.fn(),
}));
vi.mock("next/cache", () => ({ unstable_cache: (read: unknown) => read }));
vi.mock("@/lib/logging", () => ({ logError: vi.fn(), logAudit: vi.fn() }));

vi.hoisted(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://supabase.test");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "publishable");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "http://localhost:3000");
});

type Page = (props: {
  params: Promise<Record<string, string>>;
  searchParams: Promise<Record<string, string>>;
}) => unknown;

const pages = new Map<string, Page>();
for (const file of readdirSync(ADMIN, { recursive: true, encoding: "utf8" })) {
  if (!/(^|\/)page\.[jt]sx?$/.test(file)) continue;
  const { default: page }: { default: Page } = await import(join(ADMIN, file));
  pages.set(file, page);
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
      ).toEqual({ outcome: "redirect to /portal/dashboard", requests: [PROFILE_READ] });
    },
  );

  it("sees the queries of a page that an admin opens", async () => {
    signInAs("admin");
    const usersPage = pages.get("users/page.tsx");
    if (!usersPage) throw new Error("The users page is gone");
    await open(usersPage);
    expect(requests).toContain("/rest/v1/rpc/get_admin_users");
  });
});
