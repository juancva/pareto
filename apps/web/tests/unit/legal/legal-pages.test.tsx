import type { ComponentType, ReactNode } from "react";
import { renderToReadableStream } from "react-dom/server";
import { screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/legal/privacy" }));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_SITE_URL: "https://example.com" } }));
vi.mock("@/lib/hooks/use-scrolled", () => ({ useScrolled: () => false }));
vi.mock("@/lib/settings/get-public-app-settings", () => ({
  getPublicAppSettings: async () => ({ appName: "Acme" }),
}));
vi.mock("@/components/auth/auth-button", () => ({
  AuthButton: () => <button>Account</button>,
  AuthButtonCompact: () => <button>Compact account</button>,
}));

import MarketingLayout from "@/app/(marketing)/layout";
import LegalLayout from "@/app/legal/layout";
import sitemap from "@/app/sitemap";

const LEGAL_PATHS = ["/legal/terms", "/legal/privacy"];

const legalPathsIn = (region: HTMLElement) =>
  within(region)
    .getAllByRole("link")
    .map((link) => link.getAttribute("href"));

async function openPageIn(Layout: ComponentType<{ children: ReactNode }>) {
  const page = await renderToReadableStream(
    <Layout>
      <p>The page</p>
    </Layout>,
  );
  await page.allReady;
  document.body.innerHTML = await new Response(page).text();
}

it.each([
  ["marketing", MarketingLayout],
  ["legal", LegalLayout],
])("frames a %s page with the brand, the session and the legal links", async (_name, Layout) => {
  await openPageIn(Layout);

  for (const name of ["Main navigation", "Mobile navigation"]) {
    const bar = screen.getByRole("navigation", { name });
    expect(within(bar).getByRole("link", { name: "Acme" })).toHaveAttribute("href", "/");
  }
  expect(screen.getByRole("button", { name: "Account" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Compact account" })).toBeInTheDocument();
  expect(within(screen.getByRole("main")).getByText("The page")).toBeInTheDocument();

  const footer = screen.getByRole("contentinfo", { name: "Site footer" });
  expect(footer).toHaveTextContent("Acme. All rights reserved.");
  expect(legalPathsIn(footer)).toEqual(LEGAL_PATHS);
});

it("marks the legal page that is open", async () => {
  await openPageIn(LegalLayout);
  const tabs = screen.getByRole("navigation", { name: "Legal pages" });
  expect(legalPathsIn(tabs)).toEqual(LEGAL_PATHS);
  expect(within(tabs).getByRole("link", { current: "page" })).toHaveTextContent(
    /^privacy policy$/i,
  );
});

it("lists every legal page in the sitemap", () => {
  const paths = sitemap().map(({ url }) => new URL(url).pathname);
  expect(paths).toEqual(["/", ...LEGAL_PATHS]);
});
