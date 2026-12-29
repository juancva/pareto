import { beforeEach, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const { useMyOrganizations, location } = vi.hoisted(() => ({
  useMyOrganizations: vi.fn(),
  location: { pathname: "" },
}));
vi.mock("@repo/hooks", async (original) => ({
  ...(await original<typeof import("@repo/hooks")>()),
  useMyOrganizations,
  useProfile: () => ({ data: { appRole: "standard" } }),
}));
vi.mock("next/navigation", () => ({ usePathname: () => location.pathname }));
vi.mock("@/components/nav-user", () => ({ NavUser: () => null }));

import { AppBreadcrumbs } from "@/components/app-breadcrumbs";
import { AppSidebar } from "@/components/app-sidebar";
import { SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";

const ACME = {
  id: "0b9f4f0e-7f0e-4c39-9a53-1f0a8c1f6a10",
  publicId: "org_7YWHMfk9JZe1LMQ5",
  name: "Acme",
  orgRole: "member",
};
const OTHER = {
  id: "5d0f7bb8-9d2c-4f0f-8b36-2f8f6a9a2f11",
  publicId: "org_7YWHMfk9JZe1LMQ6",
  name: "Other",
  orgRole: "owner",
};

const ROOT = `/portal/o/${ACME.publicId}`;

function openAt(pathname: string) {
  location.pathname = pathname;
  render(
    <TooltipProvider>
      <SidebarProvider>
        <AppSidebar appName="Pareto" />
        <AppBreadcrumbs pathname={pathname} />
      </SidebarProvider>
    </TooltipProvider>,
  );
}

const hrefOf = (name: string) =>
  screen
    .getAllByRole("link", { name })
    .map((link) => link.getAttribute("href"))
    .find(Boolean);

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ addEventListener() {}, removeEventListener() {} }));
  useMyOrganizations.mockReturnValue({ data: [OTHER, ACME], isLoading: false });
});

it("links every page to the open organization, and marks the open page", () => {
  openAt(`${ROOT}/organization`);
  expect(screen.getByRole("button", { name: /Acme/ })).toBeInTheDocument();
  expect(hrefOf("Dashboard")).toBe(ROOT);
  expect(hrefOf("Organization")).toBe(`${ROOT}/organization`);
  expect(hrefOf("Acme")).toBe(ROOT);
  const active = screen
    .getAllByRole("link")
    .filter((link) => link.getAttribute("data-active") === "true");
  expect(active.map(({ textContent }) => textContent)).toEqual(["Organization"]);
});

it.each([
  `/portal/o/${ACME.id}`,
  `/portal/o/org_${ACME.id}`,
  "/portal/o/acme",
  "/portal/o/org_7YWHMfk9JZe1LMQ7",
  "/portal/o/user_7YWHMfk9JZe1LMQ5",
  "/portal/o/org_7ywhmfk9jze1lmq5",
])("selects no organization at %s", (pathname) => {
  openAt(pathname);
  expect(screen.getByRole("button", { name: /Choose an organization/ })).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Organization" })).not.toBeInTheDocument();
});
