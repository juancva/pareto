import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  dehydrate,
  HydrationBoundary,
  QueryClient,
  QueryClientProvider,
  type DehydratedState,
} from "@tanstack/react-query";

const { rpc, replace, performLogout } = vi.hoisted(() => ({
  rpc: vi.fn(),
  replace: vi.fn(),
  performLogout: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));
vi.mock("@repo/db", () => ({ createClient: () => ({ rpc }) }));
vi.mock("@/lib/auth/logout", () => ({ performLogout }));

import { organizationKeys, profileKeys, type InvitationReading } from "@repo/hooks";
import { AppError, ERROR_TEXT } from "@repo/db/errors";
import { InvitationCard } from "@/components/organizations/invitation-card";
import { RAW_PROFILE } from "../../utils/raw-profile";

const PUBLIC_ID = "org_7YWHMfk9JZe1LMQ5";
const openInvitation = (organization_name = "Acme", expires_at = "2099-01-01T12:00:00Z") => ({
  data: { organization_name, org_role: "admin", invited_by: "ada@example.test", expires_at },
  error: null,
});
const refusedWith = (code: string) => ({ data: null, error: { code, message: "x" } });
const CLOSED = refusedWith("INV01");
const FOR_ANOTHER = refusedWith("INV02");

const server = {
  email: "guest@example.test",
  invitation: async (): Promise<unknown> => openInvitation(),
  answer: async (): Promise<unknown> => ({ data: PUBLIC_ID, error: null }),
};
const callsTo = (name: string) => rpc.mock.calls.filter(([called]) => called === name);
const reads = () => callsTo("get_my_invitation").length;

const later = () => {
  let settle: (reply: unknown) => void = () => {};
  const reply = new Promise((resolve) => (settle = resolve));
  return { reply: () => reply, settle: (value: unknown) => act(async () => settle(value)) };
};

async function openCard() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const page = (state?: DehydratedState) => (
    <QueryClientProvider client={client}>
      <HydrationBoundary state={state}>
        <InvitationCard code="c0de" />
      </HydrationBoundary>
    </QueryClientProvider>
  );
  const { rerender } = render(page());
  await screen.findByRole("heading");
  const hearChange = () =>
    act(async () => void client.invalidateQueries({ queryKey: organizationKeys.all }));
  const refreshPageWith = (reading: InvitationReading) => {
    const serverClient = new QueryClient();
    serverClient.setQueryData(organizationKeys.myInvitation("c0de"), reading, {
      updatedAt: Date.now() + 1000,
    });
    return act(async () => rerender(page(dehydrate(serverClient))));
  };
  return { client, hearChange, refreshPageWith };
}
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

const cookieWritten = vi.spyOn(document, "cookie", "set");

describe("InvitationCard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    server.email = "guest@example.test";
    server.invitation = async () => openInvitation();
    server.answer = async () => ({ data: PUBLIC_ID, error: null });
    rpc.mockImplementation(async (name: string) => {
      if (name === "get_my_profile") {
        return { data: { ...RAW_PROFILE, email: server.email }, error: null };
      }
      return name === "get_my_invitation" ? server.invitation() : server.answer();
    });
  });

  afterEach(() => vi.useRealTimers());

  it("says who invites, to what and with which role, and opens the organization on accept", async () => {
    await openCard();
    expect(screen.getByRole("heading", { name: "Join Acme" })).toBeInTheDocument();
    expect(screen.getByText(/ada@example.test invited you to be an admin/)).toBeInTheDocument();

    press("Accept invitation");
    await waitFor(() => expect(replace).toHaveBeenCalledExactlyOnceWith("/portal"));
    expect(cookieWritten).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining(`last_organization=${PUBLIC_ID};`),
    );
    expect(callsTo("answer_my_invitation")).toEqual([
      ["answer_my_invitation", { p_code: "c0de", p_accept: true }],
    ]);
    expect(screen.getByRole("button", { name: "One moment..." })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Accept invitation" })).not.toBeInTheDocument();
  });

  it("goes to the landing page on decline", async () => {
    server.answer = async () => ({ data: null, error: null });
    await openCard();
    press("Decline invitation");
    await waitFor(() => expect(replace).toHaveBeenCalledExactlyOnceWith("/portal"));
    expect(cookieWritten).not.toHaveBeenCalled();
    expect(callsTo("answer_my_invitation")[0]?.[1]).toMatchObject({ p_accept: false });
  });

  it("shows an invitation that is withdrawn while it is open", async () => {
    const { hearChange } = await openCard();
    server.invitation = async () => CLOSED;
    await hearChange();
    expect(
      await screen.findByRole("heading", { name: "This invitation no longer works" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to the app" })).toHaveAttribute("href", "/portal");
  });

  it("stops offering an invitation when its time passes, but not while the answer is sent", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const inTwoMinutes = new Date(Date.now() + 120_000).toISOString();
    server.invitation = async () => openInvitation("Acme", inTwoMinutes);
    await openCard();
    const answer = later();
    server.answer = answer.reply;
    press("Accept invitation");
    await act(() => vi.advanceTimersByTimeAsync(180_000));
    expect(screen.getByRole("heading", { name: "Join Acme" })).toBeInTheDocument();

    await answer.settle(refusedWith("XX000"));
    expect(
      await screen.findByRole("heading", { name: "This invitation no longer works" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Accept invitation" })).not.toBeInTheDocument();
  });

  it("does not read the invitation again while the answer is sent, nor after it succeeds", async () => {
    const { hearChange } = await openCard();
    const answer = later();
    server.answer = answer.reply;
    press("Accept invitation");
    await screen.findByRole("button", { name: "One moment..." });
    server.invitation = async () => CLOSED;
    const readsBefore = reads();

    await hearChange();
    expect(reads()).toBe(readsBefore);

    await answer.settle({ data: PUBLIC_ID, error: null });
    await hearChange();
    expect(replace).toHaveBeenCalledOnce();
    expect(reads()).toBe(readsBefore);
    expect(screen.getByRole("heading", { name: "Join Acme" })).toBeInTheDocument();
  });

  it("keeps the invitation when the page refreshes with the effect of the answer", async () => {
    const { refreshPageWith } = await openCard();
    const answer = later();
    server.answer = answer.reply;
    press("Accept invitation");
    await screen.findByRole("button", { name: "One moment..." });

    await refreshPageWith({ refusal: "invitation_closed" });
    expect(screen.getByRole("heading", { name: "Join Acme" })).toBeInTheDocument();

    await answer.settle({ data: PUBLIC_ID, error: null });
    await refreshPageWith({ refusal: "invitation_closed" });
    expect(replace).toHaveBeenCalledOnce();
    expect(screen.getByRole("heading", { name: "Join Acme" })).toBeInTheDocument();
  });

  it("ignores a reading that was on its way when the person answered", async () => {
    const { hearChange } = await openCard();
    const reading = later();
    server.invitation = reading.reply;
    await hearChange();

    const answer = later();
    server.answer = answer.reply;
    press("Accept invitation");
    await screen.findByRole("button", { name: "One moment..." });
    await reading.settle(CLOSED);
    await answer.settle({ data: PUBLIC_ID, error: null });

    expect(replace).toHaveBeenCalledOnce();
    expect(screen.getByRole("heading", { name: "Join Acme" })).toBeInTheDocument();
  });

  it("says why an answer failed and reads the invitation again", async () => {
    const { hearChange } = await openCard();
    server.answer = async () => refusedWith("");
    server.invitation = async () => openInvitation("Acme Two");
    press("Accept invitation");

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Join Acme Two" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Accept invitation" })).toBeEnabled();
    expect(replace).not.toHaveBeenCalled();

    server.invitation = async () => openInvitation("Acme Three");
    await hearChange();
    expect(await screen.findByRole("heading", { name: "Join Acme Three" })).toBeInTheDocument();
  });

  it("keeps both answers when there is no connection", async () => {
    await openCard();
    const offline = { data: null, error: { code: "", message: "TypeError: Failed to fetch" } };
    server.answer = async () => offline;
    server.invitation = async () => offline;
    press("Accept invitation");
    expect(await screen.findByRole("alert")).toHaveTextContent("Network error");
    expect(screen.getByRole("button", { name: "Accept invitation" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Decline invitation" })).toBeEnabled();
  });

  it.each(["get_my_invitation", "get_my_profile"])(
    "says that %s could not be refreshed, keeps the invitation and recovers on retry",
    async (failing) => {
      const { client } = await openCard();
      const answers = rpc.getMockImplementation()!;
      rpc.mockImplementation(async (name: string) =>
        name === failing ? refusedWith("XX000") : answers(name),
      );
      await act(async () => void client.invalidateQueries());
      expect(await screen.findByText(/Could not refresh this invitation/)).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "Join Acme" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Accept invitation" })).toBeEnabled();

      rpc.mockImplementation(answers);
      server.invitation = async () => openInvitation("Acme Two");
      press("Try again");
      expect(await screen.findByRole("heading", { name: "Join Acme Two" })).toBeInTheDocument();
      expect(screen.queryByText(/Could not refresh/)).not.toBeInTheDocument();
    },
  );

  it("offers no retry of the reading while the answer is sent", async () => {
    const { hearChange } = await openCard();
    server.invitation = async () => refusedWith("XX000");
    await hearChange();
    await screen.findByRole("button", { name: "Try again" });

    server.answer = later().reply;
    press("Accept invitation");
    await screen.findByRole("button", { name: "One moment..." });
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Join Acme" })).toBeInTheDocument();
  });

  it("says why nothing could be read, instead of a blank page", async () => {
    server.invitation = async () => refusedWith("XX000");
    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <InvitationCard code="c0de" />
      </QueryClientProvider>,
    );
    expect(await screen.findByText("Could not load this invitation")).toBeInTheDocument();
    server.invitation = async () => openInvitation();
    press("Try again");
    expect(await screen.findByRole("heading", { name: "Join Acme" })).toBeInTheDocument();
  });

  it("offers no answer for an invitation that is closed", async () => {
    server.invitation = async () => CLOSED;
    await openCard();
    expect(
      screen.getByRole("heading", { name: "This invitation no longer works" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("shows the new email of the person together with the decision about it", async () => {
    const { client, hearChange } = await openCard();
    server.email = "new@example.test";
    server.invitation = async () => FOR_ANOTHER;
    await act(async () => void client.invalidateQueries({ queryKey: profileKeys.mine() }));
    await hearChange();
    expect(await screen.findByText(/logged in as new@example.test/)).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "This invitation is for another address" }),
    ).toBeInTheDocument();
  });

  it("stays on the card and says so when the sign out fails", async () => {
    server.invitation = async () => FOR_ANOTHER;
    performLogout.mockRejectedValue(new AppError("unavailable"));
    await openCard();
    press("Use another account");
    expect(await screen.findByRole("alert")).toHaveTextContent(ERROR_TEXT.unavailable);
    expect(screen.getByRole("button", { name: "Use another account" })).toBeEnabled();
  });

  it("signs out before another account is used, without reading as nobody", async () => {
    server.invitation = async () => FOR_ANOTHER;
    performLogout.mockReturnValue(new Promise(() => {}));
    const { client, hearChange } = await openCard();
    expect(screen.getByText(/logged in as guest@example.test/)).toBeInTheDocument();
    const readsBefore = reads();

    press("Use another account");
    await hearChange();
    await act(async () => client.clear());
    expect(performLogout).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "Logging out..." })).toBeDisabled();
    expect(reads()).toBe(readsBefore);
  });
});
