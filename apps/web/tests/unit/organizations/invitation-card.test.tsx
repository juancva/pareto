import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const { rpc, replace, refresh, performLogout } = vi.hoisted(() => ({
  rpc: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
  performLogout: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace, refresh }) }));
vi.mock("@repo/db", () => ({ createClient: () => ({ rpc }) }));
vi.mock("@/lib/auth/logout", () => ({ performLogout }));
vi.mock("@/components/realtime/realtime-refresh-listener", () => ({
  RealtimeRefreshListener: ({ alsoOnConnect }: { alsoOnConnect?: boolean }) => (
    <span>{alsoOnConnect ? "live from the start" : "live"}</span>
  ),
}));

import { InvitationCard, type InvitationReading } from "@/components/organizations/invitation-card";

const ID = "0b9f4f0e-7f0e-4c39-9a53-1f0a8c1f6a10";
const OPEN: InvitationReading = {
  invitation: { organizationName: "Acme", orgRole: "admin", invitedBy: "ada@example.com" },
};

const card = (reading: InvitationReading) => (
  <QueryClientProvider client={new QueryClient()}>
    <InvitationCard code="c0de" email="guest@example.com" reading={reading} />
  </QueryClientProvider>
);

describe("InvitationCard", () => {
  beforeEach(() => vi.clearAllMocks());

  it("says who invites, to what and with which role, and opens the organization on accept", async () => {
    rpc.mockResolvedValue({ data: ID, error: null });
    render(card(OPEN));
    expect(screen.getByRole("heading", { name: "Join Acme" })).toBeInTheDocument();
    expect(screen.getByText(/ada@example.com invited you to be an admin/)).toBeInTheDocument();
    expect(screen.getByText("live from the start")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Accept invitation" }));
    await waitFor(() => expect(replace).toHaveBeenCalledExactlyOnceWith(`/portal/o/org_${ID}`));
    expect(rpc).toHaveBeenCalledExactlyOnceWith("answer_my_invitation", {
      p_code: "c0de",
      p_accept: true,
    });
    expect(screen.getByRole("button", { name: "One moment..." })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Accept invitation" })).not.toBeInTheDocument();
    expect(screen.queryByText(/^live/)).not.toBeInTheDocument();
  });

  it("goes to the landing page on decline", async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    render(card(OPEN));
    fireEvent.click(screen.getByRole("button", { name: "Decline invitation" }));
    await waitFor(() => expect(replace).toHaveBeenCalledExactlyOnceWith("/portal"));
    expect(rpc.mock.calls[0]?.[1]).toMatchObject({ p_accept: false });
  });

  it("keeps both answers and says why when it fails", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "INV01", message: "x" } });
    render(card(OPEN));
    fireEvent.click(screen.getByRole("button", { name: "Accept invitation" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("no longer works");
    expect(screen.getByRole("button", { name: "Accept invitation" })).toBeEnabled();
    expect(replace).not.toHaveBeenCalled();
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("does not reload the page while there is no connection", async () => {
    rpc.mockResolvedValue({
      data: null,
      error: { code: "", message: "TypeError: Failed to fetch" },
    });
    render(card(OPEN));
    fireEvent.click(screen.getByRole("button", { name: "Accept invitation" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Network error");
    expect(refresh).not.toHaveBeenCalled();
  });

  it("offers no answer for an invitation that is closed", () => {
    render(card({ refusal: "invitation_closed" }));
    expect(
      screen.getByRole("heading", { name: "This invitation no longer works" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("signs out before another account is used", () => {
    performLogout.mockReturnValue(new Promise(() => {}));
    render(card({ refusal: "invitation_for_another" }));
    expect(screen.getByText(/signed in as guest@example.com/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Use another account" }));
    expect(performLogout).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "Signing out..." })).toBeDisabled();
  });
});
