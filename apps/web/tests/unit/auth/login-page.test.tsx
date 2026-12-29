import type { ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const { mockGetShownVersions } = vi.hoisted(() => ({ mockGetShownVersions: vi.fn() }));

vi.mock("@/lib/env", () => ({
  env: {
    get NEXT_PUBLIC_AUTH_PROVIDERS() {
      return process.env.NEXT_PUBLIC_AUTH_PROVIDERS;
    },
  },
}));
vi.mock("@/lib/legal/published-documents", () => ({ getShownVersions: mockGetShownVersions }));
vi.mock("@/lib/settings/get-public-app-settings", () => ({
  getPublicAppSettings: async () => ({
    supportEmail: "support@example.test",
    magicLinkEnabled: false,
  }),
}));
vi.mock("@/components/auth/auth-split-layout", () => ({
  AuthSplitLayout: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("@/components/auth/login-toggle", () => ({
  LoginToggle: ({ shownVersions }: { shownVersions: string | null }) => (
    <p>versions: {String(shownVersions)}</p>
  ),
}));

async function openLogin(providers: string) {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_AUTH_PROVIDERS", providers);
  const { default: Page } = await import("@/app/(auth)/login/page");
  render(await Page());
}

afterEach(() => vi.unstubAllEnvs());

it("opens even when the legal pages cannot be read, if no provider needs them", async () => {
  mockGetShownVersions.mockRejectedValue(new Error("database down"));
  await openLogin("");
  expect(screen.getByText("versions: null")).toBeInTheDocument();
});

it("hands the published versions to the provider buttons", async () => {
  mockGetShownVersions.mockResolvedValue("3,2");
  await openLogin("github");
  expect(screen.getByText("versions: 3,2")).toBeInTheDocument();
});
