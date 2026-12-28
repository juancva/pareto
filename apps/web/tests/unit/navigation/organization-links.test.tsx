import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { PublicIdOutput } from "@repo/utils";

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
import { PublicIdOutputProvider } from "@/components/providers/public-id-output-provider";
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
  publicId: null,
  name: "Other",
  orgRole: "owner",
};

const WRITTEN: [PublicIdOutput, string][] = [
  ["prefixed_uuid", `/portal/o/org_${ACME.id}`],
  ["uuid", `/portal/o/${ACME.id}`],
  ["compact", `/portal/o/${ACME.publicId}`],
];
const OPENED = WRITTEN.map(([, root]) => root);

function openAt(pathname: string, output: PublicIdOutput) {
  location.pathname = pathname;
  render(
    <PublicIdOutputProvider value={output}>
      <TooltipProvider>
        <SidebarProvider>
          <AppSidebar appName="Pareto" />
          <AppBreadcrumbs pathname={pathname} />
        </SidebarProvider>
      </TooltipProvider>
    </PublicIdOutputProvider>,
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

describe.each(WRITTEN)("the links of an open organization, written as %s", (output, root) => {
  it.each(OPENED)("belong to the organization opened as %s", (opened) => {
    openAt(`${opened}/organization`, output);
    expect(screen.getByRole("button", { name: /Acme/ })).toBeInTheDocument();
    expect(hrefOf("Dashboard")).toBe(root);
    expect(hrefOf("Organization")).toBe(`${root}/organization`);
    expect(hrefOf("Acme")).toBe(root);
    const active = screen
      .getAllByRole("link")
      .filter((link) => link.getAttribute("data-active") === "true");
    expect(active.map(({ textContent }) => textContent)).toEqual(["Organization"]);
  });
});

it.each([
  "/portal/o/user_0b9f4f0e-7f0e-4c39-9a53-1f0a8c1f6a10",
  "/portal/o/acme",
  "/portal/o/org_7YWHMfk9JZe1LMQ4",
  "/portal/o/user_7YWHMfk9JZe1LMQ5",
  "/portal/o/org_7ywhmfk9jze1lmq5",
  "/portal/o/org_11111111-1111-4111-8111-111111111111",
])("selects no organization at %s", (pathname) => {
  openAt(pathname, "prefixed_uuid");
  expect(screen.getByRole("button", { name: /Choose an organization/ })).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Organization" })).not.toBeInTheDocument();
});
