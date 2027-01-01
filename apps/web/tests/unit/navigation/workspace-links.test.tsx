import { beforeEach, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const { useMyWorkspaces, location } = vi.hoisted(() => ({
  useMyWorkspaces: vi.fn(),
  location: { pathname: "" },
}));
vi.mock("@repo/hooks", async (original) => ({
  ...(await original<typeof import("@repo/hooks")>()),
  useMyWorkspaces,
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
  publicId: "ws_7YWHMfk9JZe1LMQ5",
  name: "Acme",
  workspaceRole: "member",
};
const OTHER = {
  id: "5d0f7bb8-9d2c-4f0f-8b36-2f8f6a9a2f11",
  publicId: "ws_7YWHMfk9JZe1LMQ6",
  name: "Other",
  workspaceRole: "owner",
};

const ROOT = `/portal/w/${ACME.publicId}`;

function openAt(pathname: string) {
  location.pathname = pathname;
  render(
    <TooltipProvider>
      <SidebarProvider>
        <AppSidebar />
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
  useMyWorkspaces.mockReturnValue({ data: [OTHER, ACME], isLoading: false });
});

it("links every page to the open workspace, and marks the open page", () => {
  openAt(`${ROOT}/workspace`);
  expect(screen.getByRole("button", { name: /Acme/ })).toBeInTheDocument();
  expect(hrefOf("Dashboard")).toBe(ROOT);
  expect(hrefOf("Workspace")).toBe(`${ROOT}/workspace`);
  expect(hrefOf("Acme")).toBe(ROOT);
  const active = screen
    .getAllByRole("link")
    .filter((link) => link.getAttribute("data-active") === "true");
  expect(active.map(({ textContent }) => textContent)).toEqual(["Workspace"]);
});

it("selects no workspace at the address of one the person is not in", () => {
  openAt("/portal/w/ws_7YWHMfk9JZe1LMQ7");
  expect(screen.getByRole("button", { name: /Choose a workspace/ })).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Workspace" })).not.toBeInTheDocument();
});
