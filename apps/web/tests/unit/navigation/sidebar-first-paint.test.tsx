// @vitest-environment node

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToString } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import { RAW_PROFILE } from "../../utils/raw-profile";

const { request } = vi.hoisted(() => ({
  request: { cookies: new Map<string, { value: string }>() },
}));
vi.mock("next/headers", () => ({ cookies: async () => request.cookies }));
vi.mock("next/navigation", () => ({ usePathname: () => "/portal" }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({}) }));
vi.mock("@/lib/get-query-client", () => ({ getQueryClient: () => new QueryClient() }));
vi.mock("@/lib/auth/guards", () => ({ requireActiveUser: async () => ({ profile: RAW_PROFILE }) }));
vi.mock("@/lib/auth/profile-cache", () => ({ seedMyProfile: async () => undefined }));
vi.mock("@repo/hooks", async (original) => ({
  ...(await original<typeof import("@repo/hooks")>()),
  useProfile: () => ({ data: { appRole: "standard" } }),
  useMyOrganizations: () => ({ data: [], isLoading: false }),
  myOrganizationsQueryOptions: () => ({ queryKey: ["organizations"], queryFn: async () => [] }),
}));
vi.mock("@/components/theme-sync", () => ({ ThemeSync: () => null }));
vi.mock("@/components/activity-heartbeat", () => ({ ActivityHeartbeat: () => null }));
vi.mock("@/components/deactivation-guard", () => ({
  DeactivationGuard: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock("@/components/site-header", () => ({ SiteHeader: () => null }));
vi.mock("@/components/nav-user", () => ({ NavUser: () => null }));

import AppLayout from "@/app/(app)/layout";

beforeEach(() => request.cookies.clear());

it.each([
  { cookie: undefined, state: "rail", collapsible: "icon" },
  { cookie: "false", state: "rail", collapsible: "icon" },
  { cookie: "true", state: "sidebar", collapsible: "" },
])("draws the $state on the server when the cookie is $cookie", async ({ cookie, collapsible }) => {
  if (cookie) request.cookies.set("sidebar_state", { value: cookie });
  const html = renderToString(
    <QueryClientProvider client={new QueryClient()}>
      {await AppLayout({ children: null })}
    </QueryClientProvider>,
  );
  expect(html).toContain(`data-collapsible="${collapsible}"`);
});
