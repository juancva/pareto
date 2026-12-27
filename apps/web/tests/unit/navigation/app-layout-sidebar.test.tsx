import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import AppLayout from "@/app/(app)/layout";

const cookie = vi.hoisted(() => vi.fn<(name: string) => { value: string } | undefined>());

vi.mock("next/headers", () => ({ cookies: async () => ({ get: cookie }) }));
vi.mock("@/lib/auth/guards", () => ({ requireActiveUser: async () => ({ profile: {} }) }));
vi.mock("@/lib/auth/profile-cache", () => ({ dehydratedProfileState: async () => null }));
vi.mock("@/lib/settings/get-public-app-settings", () => ({
  getPublicAppSettings: async () => ({}),
}));
vi.mock("@/components/app-sidebar", () => ({ AppSidebar: () => null }));
vi.mock("@/components/site-header", () => ({ SiteHeader: () => null }));
vi.mock("@/components/theme-sync", () => ({ ThemeSync: () => null }));
vi.mock("@/components/activity-heartbeat", () => ({ ActivityHeartbeat: () => null }));
vi.mock("@/components/deactivation-guard", () => ({
  DeactivationGuard: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("@/components/ui/sidebar", () => ({
  SidebarProvider: ({ defaultOpen }: { defaultOpen: boolean }) => (defaultOpen ? "open" : "closed"),
  SidebarInset: ({ children }: { children: ReactNode }) => children,
}));

it.each([
  ["closed", { value: "false" }],
  ["open", { value: "true" }],
  ["open", undefined],
])("starts with the sidebar %s when the browser saved %o", async (state, saved) => {
  cookie.mockImplementation((name) => (name === "sidebar_state" ? saved : undefined));
  render(
    <QueryClientProvider client={new QueryClient()}>
      {await AppLayout({ children: null })}
    </QueryClientProvider>,
  );
  expect(screen.getByText(state)).toBeInTheDocument();
});
