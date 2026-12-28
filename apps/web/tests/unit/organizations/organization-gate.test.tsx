import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render as renderAlone, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const { useMyOrganizations, replace } = vi.hoisted(() => ({
  useMyOrganizations: vi.fn(),
  replace: vi.fn(),
}));
vi.mock("@repo/hooks", async (original) => ({
  ...(await original<typeof import("@repo/hooks")>()),
  useMyOrganizations,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));

import { organizationKeys } from "@repo/hooks";
import type { PublicIdSelector } from "@repo/utils";
import { NoOrganization } from "@/components/organizations/no-organization";
import { OrganizationGate } from "@/components/organizations/organization-gate";

const ACME = {
  id: "0b9f4f0e-7f0e-4c39-9a53-1f0a8c1f6a10",
  publicId: "org_7YWHMfk9JZe1LMQ5",
  name: "Acme",
  orgRole: "member",
};
const NORTHWIND = {
  id: "5d0f7bb8-9d2c-4f0f-8b36-2f8f6a9a2f11",
  publicId: "org_7YWHMfk9JZe1LMQ6",
  name: "Northwind",
  orgRole: "owner",
};

type MyOrganizationRow = Omit<typeof ACME, "publicId"> & { publicId: string | null };

const refetch = vi.fn();
const reads = (state: object) =>
  useMyOrganizations.mockReturnValue({
    data: undefined,
    error: null,
    isFetching: false,
    isPaused: false,
    refetch,
    ...state,
  });
const belongsTo = (data: MyOrganizationRow[], isFetching = false) => reads({ data, isFetching });
const FAILED_READS = [
  ["failed", { error: new Error("down") }],
  ["is waiting for a connection", { isPaused: true }],
] as const;

const queryClient = new QueryClient();
const render = (screen: React.ReactElement) =>
  renderAlone(screen, {
    wrapper: ({ children }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    ),
  });

const Screen = ({ selector = { id: ACME.id } }: { selector?: PublicIdSelector }) => (
  <OrganizationGate selector={selector}>
    <p>Inside</p>
  </OrganizationGate>
);

describe("OrganizationGate", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.history.replaceState(null, "", `/portal/o/org_${ACME.id}`);
    document.cookie = "last_organization=; path=/portal; max-age=0";
  });

  it("shows the organization and remembers it as the last one visited", () => {
    belongsTo([ACME], true);
    render(<Screen />);
    expect(screen.getByText("Inside")).toBeInTheDocument();
    expect(document.cookie).toContain(`last_organization=${ACME.id}`);
  });

  it("opens the one its short ID names, and closes it like any other", () => {
    belongsTo([NORTHWIND, ACME]);
    const { rerender } = render(<Screen selector={{ publicId: ACME.publicId }} />);
    expect(screen.getByText("Inside")).toBeInTheDocument();
    expect(document.cookie).toContain(`last_organization=${ACME.id}`);
    queryClient.setQueryData(organizationKeys.invitations(ACME.id), []);
    belongsTo([NORTHWIND]);
    rerender(<Screen selector={{ publicId: ACME.publicId }} />);
    expect(
      screen.getByRole("heading", { name: "You no longer have access to Acme" }),
    ).toBeVisible();
    expect(queryClient.getQueryData(organizationKeys.invitations(ACME.id))).toBeUndefined();
  });

  it("opens none when no organization of the person has the short ID", () => {
    belongsTo([NORTHWIND, { ...ACME, publicId: null }]);
    render(<Screen selector={{ publicId: ACME.publicId }} />);
    expect(screen.queryByText("Inside")).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "This organization is not available to you" }),
    ).toBeVisible();
  });

  it("closes at once when the person is removed, and offers another organization", () => {
    belongsTo([ACME, NORTHWIND]);
    const { rerender } = render(<Screen />);
    belongsTo([NORTHWIND]);
    rerender(<Screen />);
    expect(screen.queryByText("Inside")).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "You no longer have access to Acme" }),
    ).toBeVisible();
    expect(screen.getByRole("link", { name: "Go to Northwind" })).toHaveAttribute(
      "href",
      `/portal/o/org_${NORTHWIND.id}`,
    );
  });

  it("forgets the people of the organization that closed, and of no other", () => {
    const peopleOf = (id: string) => organizationKeys.invitations(id);
    queryClient.setQueryData(peopleOf(ACME.id), []);
    queryClient.setQueryData(peopleOf(NORTHWIND.id), []);
    belongsTo([ACME, NORTHWIND]);
    const { rerender } = render(<Screen />);
    expect(queryClient.getQueryData(peopleOf(ACME.id))).toBeDefined();
    belongsTo([NORTHWIND]);
    rerender(<Screen />);
    expect(queryClient.getQueryData(peopleOf(ACME.id))).toBeUndefined();
    expect(queryClient.getQueryData(peopleOf(NORTHWIND.id))).toBeDefined();
  });

  it("offers the account to a person removed from their only one", () => {
    belongsTo([]);
    render(<Screen />);
    expect(screen.getByRole("link", { name: "Open my account" })).toHaveAttribute(
      "href",
      "/portal/account",
    );
  });

  it("stays closed when the browser brings the page back after the removal", () => {
    belongsTo([NORTHWIND], true);
    const { rerender } = render(<Screen />);
    expect(screen.queryByText("Inside")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
    belongsTo([NORTHWIND]);
    rerender(<Screen />);
    expect(
      screen.getByRole("heading", { name: "This organization is not available to you" }),
    ).toBeVisible();
    expect(document.cookie).not.toContain(ACME.id);
  });

  it("opens when the person is added while they look at the refusal", () => {
    belongsTo([]);
    const { rerender } = render(<Screen />);
    belongsTo([ACME]);
    rerender(<Screen />);
    expect(screen.getByText("Inside")).toBeInTheDocument();
  });
});

describe("OrganizationGate without an answer", () => {
  beforeEach(() => vi.clearAllMocks());

  it.each(FAILED_READS)(
    "asks to try again, and refuses nobody, when the read %s",
    (_why, state) => {
      reads(state);
      render(<Screen />);
      expect(screen.queryByText("Inside")).not.toBeInTheDocument();
      expect(screen.queryByRole("heading")).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Try again" }));
      expect(refetch).toHaveBeenCalledOnce();
    },
  );

  it("keeps the refusal in place while it reads again", () => {
    belongsTo([]);
    const { rerender } = render(<Screen />);
    belongsTo([], true);
    rerender(<Screen />);
    expect(screen.getByRole("heading")).toBeVisible();
  });
});

describe("NoOrganization", () => {
  beforeEach(() => vi.clearAllMocks());

  it("leaves for the organization the person was added to", () => {
    belongsTo([ACME]);
    render(<NoOrganization />);
    expect(replace).toHaveBeenCalledExactlyOnceWith(`/portal/o/org_${ACME.id}`);
  });

  it("does not trust a list read before, which may name one already lost", () => {
    belongsTo([ACME], true);
    render(<NoOrganization />);
    expect(replace).not.toHaveBeenCalled();
  });

  it.each(FAILED_READS)("nor one it could not read again, because the read %s", (_why, state) => {
    reads({ data: [ACME], ...state });
    render(<NoOrganization />);
    expect(replace).not.toHaveBeenCalled();
  });
});
