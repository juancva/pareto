import { afterEach, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const { mockGetShownVersions, address } = vi.hoisted(() => ({
  mockGetShownVersions: vi.fn(),
  address: { search: "" },
}));

vi.mock("@/lib/env", () => ({
  env: {
    get NEXT_PUBLIC_AUTH_PROVIDERS() {
      return process.env.NEXT_PUBLIC_AUTH_PROVIDERS;
    },
  },
}));
vi.mock("@/lib/brand", () => ({ brand: { supportEmail: "care@brand.example" } }));
vi.mock("@/lib/legal/published-documents", () => ({ getShownVersions: mockGetShownVersions }));
vi.mock("@/lib/settings/get-public-app-settings", () => ({
  getPublicAppSettings: async () => ({ magicLinkEnabled: false }),
}));
vi.mock("@repo/db", () => ({ createClient: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(address.search),
}));
vi.mock("@/components/auth/oauth-buttons", () => ({
  OAuthButtons: ({ shownVersions }: { shownVersions: string | null }) => (
    <p>versions: {String(shownVersions)}</p>
  ),
}));

async function openLogin(providers: string, search = "") {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_AUTH_PROVIDERS", providers);
  address.search = search;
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

it("gives a deactivated person the support address of the brand", async () => {
  await openLogin("", "reason=deactivated");
  expect(screen.getByRole("link", { name: /Contact support/ })).toHaveAttribute(
    "href",
    "mailto:care@brand.example",
  );
});
