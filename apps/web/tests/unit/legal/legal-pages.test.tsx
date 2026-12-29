import type { ComponentType, ReactNode } from "react";
import { renderToReadableStream } from "react-dom/server";
import { render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/legal/privacy" }));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_SITE_URL: "https://example.com/" } }));
vi.mock("@/lib/hooks/use-scrolled", () => ({ useScrolled: () => false }));
vi.mock("@/lib/settings/get-public-app-settings", () => ({
  getPublicAppSettings: async () => ({ appName: "Acme" }),
}));
vi.mock("@/components/auth/auth-button", () => ({
  AuthButton: () => <button>Account</button>,
}));

import MarketingLayout from "@/app/(marketing)/layout";
import LegalLayout from "@/app/legal/layout";
import { HtmlRenderer } from "@/components/html-renderer";
import robots from "@/app/robots";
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

  const bar = within(screen.getByRole("navigation", { name: /main|mobile/i }));
  expect(bar.getByRole("link", { name: "Acme" })).toHaveAttribute("href", "/");
  expect(bar.getByRole("button", { name: "Account" })).toBeInTheDocument();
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

it("shows a stored page with only the markup that the editor can save", () => {
  render(<HtmlRenderer html='<form><input></form><p style="color:red">Body</p>' />);
  expect(screen.getByText("Body").parentElement?.innerHTML).toBe("<p>Body</p>");
});

it("lists every legal page in the sitemap, also when the site URL ends in a slash", () => {
  const paths = sitemap().map(({ url }) => new URL(url).pathname);
  expect(paths).toEqual(["/", ...LEGAL_PATHS]);
  expect(robots().sitemap).toBe("https://example.com/sitemap.xml");
});
