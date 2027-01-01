import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render as renderAlone, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const { useMyWorkspaces, replace } = vi.hoisted(() => ({
  useMyWorkspaces: vi.fn(),
  replace: vi.fn(),
}));
vi.mock("@repo/hooks", async (original) => ({
  ...(await original<typeof import("@repo/hooks")>()),
  useMyWorkspaces,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));

import { workspaceKeys } from "@repo/hooks";
import { NoWorkspace } from "@/components/workspaces/no-workspace";
import { WorkspaceGate } from "@/components/workspaces/workspace-gate";

const ACME = {
  id: "0b9f4f0e-7f0e-4c39-9a53-1f0a8c1f6a10",
  publicId: "ws_7YWHMfk9JZe1LMQ5",
  name: "Acme",
  workspaceRole: "member",
};
const NORTHWIND = {
  id: "5d0f7bb8-9d2c-4f0f-8b36-2f8f6a9a2f11",
  publicId: "ws_7YWHMfk9JZe1LMQ6",
  name: "Northwind",
  workspaceRole: "owner",
};

const refetch = vi.fn();
const reads = (state: object) =>
  useMyWorkspaces.mockReturnValue({
    data: undefined,
    error: null,
    isFetching: false,
    isPaused: false,
    refetch,
    ...state,
  });
const belongsTo = (data: (typeof ACME)[], isFetching = false) => reads({ data, isFetching });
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

const Screen = () => (
  <WorkspaceGate publicId={ACME.publicId}>
    <p>Inside</p>
  </WorkspaceGate>
);

describe("WorkspaceGate", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.history.replaceState(null, "", `/portal/w/${ACME.publicId}`);
    document.cookie = "last_workspace=; path=/portal; max-age=0";
  });

  it("shows the workspace and remembers it as the last one visited", () => {
    belongsTo([ACME], true);
    render(<Screen />);
    expect(screen.getByText("Inside")).toBeInTheDocument();
    expect(document.cookie).toContain(`last_workspace=${ACME.publicId}`);
  });

  it("closes at once when the person is removed, and offers another workspace", () => {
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
      `/portal/w/${NORTHWIND.publicId}`,
    );
  });

  it("forgets the people of the workspace that closed, and of no other", () => {
    const peopleOf = (id: string) => workspaceKeys.invitations(id);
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
      screen.getByRole("heading", { name: "This workspace is not available to you" }),
    ).toBeVisible();
    expect(document.cookie).not.toContain(ACME.publicId);
  });

  it("opens when the person is added while they look at the refusal", () => {
    belongsTo([]);
    const { rerender } = render(<Screen />);
    belongsTo([ACME]);
    rerender(<Screen />);
    expect(screen.getByText("Inside")).toBeInTheDocument();
  });
});

describe("WorkspaceGate without an answer", () => {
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

describe("NoWorkspace", () => {
  beforeEach(() => vi.clearAllMocks());

  it("leaves for the workspace the person was added to", () => {
    belongsTo([ACME]);
    render(<NoWorkspace />);
    expect(replace).toHaveBeenCalledExactlyOnceWith(`/portal/w/${ACME.publicId}`);
  });

  it("does not trust a list read before, which may name one already lost", () => {
    belongsTo([ACME], true);
    render(<NoWorkspace />);
    expect(replace).not.toHaveBeenCalled();
  });

  it.each(FAILED_READS)("nor one it could not read again, because the read %s", (_why, state) => {
    reads({ data: [ACME], ...state });
    render(<NoWorkspace />);
    expect(replace).not.toHaveBeenCalled();
  });
});
