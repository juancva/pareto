import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const { useMyOrganizations } = vi.hoisted(() => ({ useMyOrganizations: vi.fn() }));
vi.mock("@repo/hooks", () => ({ useMyOrganizations }));

import { OrganizationGate } from "@/components/organizations/organization-gate";

const ACME = { id: "0b9f4f0e-7f0e-4c39-9a53-1f0a8c1f6a10", name: "Acme", orgRole: "member" };
const NORTHWIND = {
  id: "5d0f7bb8-9d2c-4f0f-8b36-2f8f6a9a2f11",
  name: "Northwind",
  orgRole: "owner",
};

const gate = (
  <OrganizationGate organizationId={ACME.id}>
    <p>Inside</p>
  </OrganizationGate>
);

describe("OrganizationGate", () => {
  beforeEach(() => {
    document.cookie = "last_organization=; path=/portal; max-age=0";
    window.history.replaceState(null, "", `/portal/o/${ACME.id}`);
  });

  it("shows the organization and remembers it as the last one visited", () => {
    useMyOrganizations.mockReturnValue({ data: [ACME] });
    render(gate);
    expect(screen.getByText("Inside")).toBeInTheDocument();
    expect(document.cookie).toContain(`last_organization=${ACME.id}`);
  });

  it("closes at once when the person is removed, and offers another organization", () => {
    useMyOrganizations.mockReturnValue({ data: [ACME, NORTHWIND] });
    const { rerender } = render(gate);
    useMyOrganizations.mockReturnValue({ data: [NORTHWIND] });
    rerender(
      <OrganizationGate organizationId={ACME.id}>
        <p>Inside</p>
      </OrganizationGate>,
    );
    expect(screen.queryByText("Inside")).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "You no longer have access to Acme" }),
    ).toBeVisible();
    expect(screen.getByRole("link", { name: "Go to Northwind" })).toHaveAttribute(
      "href",
      `/portal/o/${NORTHWIND.id}`,
    );
  });

  it("offers the account to a person removed from their only one", () => {
    useMyOrganizations.mockReturnValue({ data: [ACME] });
    const { rerender } = render(gate);
    useMyOrganizations.mockReturnValue({ data: [] });
    rerender(
      <OrganizationGate organizationId={ACME.id}>
        <p>Inside</p>
      </OrganizationGate>,
    );
    expect(screen.getByRole("link", { name: "Open my account" })).toHaveAttribute(
      "href",
      "/portal/account",
    );
  });

  it("trusts the server, which already let the person in, over a list read before", () => {
    useMyOrganizations.mockReturnValue({ data: [NORTHWIND] });
    render(gate);
    expect(screen.getByText("Inside")).toBeInTheDocument();
  });
});
