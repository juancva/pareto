import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";

type Session = { user: { id: string } } | null;
type AuthListener = (event: string, session: Session) => void;

const { auth, nav, mockRefresh, rpc, reportError } = vi.hoisted(() => {
  const listeners = new Set<AuthListener>();
  const emit: AuthListener = (event, session) => listeners.forEach((hear) => hear(event, session));
  return {
    auth: { listeners, emit, storedSession: null as Session, readError: null as Error | null },
    nav: { pathname: "/portal" },
    mockRefresh: vi.fn(),
    rpc: vi.fn(async (): Promise<object> => ({ data: null, error: null })),
    reportError: vi.fn(),
  };
});

vi.mock("@repo/db", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  forgetRealtimeUser: vi.fn(),
  createClient: () => ({
    channel: () => {
      const channel = { on: () => channel, subscribe: () => channel };
      return channel;
    },
    removeChannel: vi.fn(),
    rpc,
    auth: {
      getSession: () =>
        Promise.resolve({ data: { session: auth.storedSession }, error: auth.readError }),
      onAuthStateChange: (listener: AuthListener) => {
        auth.listeners.add(listener);
        const unsubscribe = () => auth.listeners.delete(listener);
        return { data: { subscription: { unsubscribe } } };
      },
    },
  }),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mockRefresh }),
  usePathname: () => nav.pathname,
}));
vi.mock("@/lib/observability", () => ({ reportError }));

import { useAdminUsers, useAnswerInvitation } from "@repo/hooks";
import { reportFailure } from "@/lib/errors/report-failure";
import { leaveAsAnotherUser } from "@/lib/auth/leave-as-another-user";
import { QueryProvider } from "@/components/providers/query-provider";
import { UnsavedChangesGuard } from "@/components/unsaved-changes-guard";

const mockReload = vi.fn();
const mockAssign = vi.fn();
Object.defineProperty(window, "location", {
  value: {
    reload: mockReload,
    assign: mockAssign,
    get pathname() {
      return nav.pathname;
    },
  },
  writable: true,
});

const session = (id: string) => ({ user: { id } });

function openTabWithDataOf(userId: string): QueryClient {
  let client!: QueryClient;
  function Capture() {
    client = useQueryClient();
    return null;
  }
  render(
    <QueryProvider>
      <Capture />
    </QueryProvider>,
  );
  act(() => auth.emit("INITIAL_SESSION", session(userId)));
  client.setQueryData(["profile"], { email: `${userId}@example.test` });
  return client;
}

it("reports a failed search by the name of its read, without what the person typed", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  rpc.mockResolvedValue({ data: null, error: { code: "42P01", message: "missing table" } });
  function Search() {
    useAdminUsers({
      page: 1,
      pageSize: 10,
      search: "Maria Lopez",
      role: null,
      status: null,
      sortBy: "created_at",
      sortDir: "desc",
    });
    return null;
  }
  render(
    <QueryProvider>
      <Search />
    </QueryProvider>,
  );
  await act(() => vi.advanceTimersByTimeAsync(5_000));
  vi.useRealTimers();
  expect(reportError).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ message: "missing table" }),
    expect.objectContaining({ source: "react-query", read: "get_admin_users" }),
  );
  expect(JSON.stringify(reportError.mock.calls)).not.toContain("Maria");
});

it("reports a failed change whose hook does not report it, without what was sent", async () => {
  reportError.mockClear();
  rpc.mockResolvedValue({ data: null, error: { code: "42P01", message: "missing table" } });
  function Invitation() {
    const { mutate } = useAnswerInvitation();
    return <button onClick={() => mutate({ code: "secret-code", accept: true })}>Accept</button>;
  }
  render(
    <QueryProvider>
      <Invitation />
    </QueryProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Accept" }));
  await waitFor(() => expect(reportError).toHaveBeenCalledOnce());
  expect(reportError).toHaveBeenCalledWith(
    expect.objectContaining({ message: "missing table" }),
    expect.objectContaining({ mutationKey: ["organizations", "answer-invitation"] }),
  );
  expect(JSON.stringify(reportError.mock.calls)).not.toContain("secret-code");
});

it("leaves the report to the hook that has its own", async () => {
  reportError.mockClear();
  function Failing() {
    const { mutate } = useMutation({
      mutationFn: () => Promise.reject(new Error("refused")),
      onError: (error) => reportFailure("own-source", error),
    });
    return <button onClick={() => mutate()}>Change</button>;
  }
  render(
    <QueryProvider>
      <Failing />
    </QueryProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Change" }));
  await waitFor(() =>
    expect(reportError).toHaveBeenCalledExactlyOnceWith(
      expect.anything(),
      expect.objectContaining({ source: "own-source" }),
    ),
  );
});

describe("QueryProvider when the account changes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.listeners.clear();
    auth.storedSession = null;
    auth.readError = null;
    nav.pathname = "/portal";
  });

  it("reloads the page when another account signs in, so no mounted screen keeps the old data", () => {
    openTabWithDataOf("maria");
    act(() => auth.emit("SIGNED_IN", session("carlos")));

    expect(mockReload).toHaveBeenCalledOnce();
  });

  it("reloads when the server had set or replaced the session without telling the browser", async () => {
    const tab = () => (
      <QueryProvider>
        <p>screen</p>
      </QueryProvider>
    );
    nav.pathname = "/login";
    const { rerender } = render(tab());
    act(() => auth.emit("INITIAL_SESSION", null));

    auth.storedSession = session("maria");
    nav.pathname = "/portal";
    await act(async () => rerender(tab()));
    expect(mockReload).not.toHaveBeenCalled();

    auth.storedSession = session("carlos");
    nav.pathname = "/portal/team";
    await act(async () => rerender(tab()));
    expect(mockReload).toHaveBeenCalledOnce();

    act(() => auth.emit("SIGNED_IN", session("ana")));
    expect(mockReload).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["reports a session that could not be read", new Error("lock"), 1],
    ["reports nothing for a visitor without a session", null, 0],
  ])("%s", async (_what, readError, reports) => {
    auth.readError = readError;
    await act(async () => render(<QueryProvider>screen</QueryProvider>));
    expect(reportError).toHaveBeenCalledTimes(reports);
  });

  it("does not reload on the first sign-in of the tab", () => {
    render(<QueryProvider>screen</QueryProvider>);
    act(() => auth.emit("INITIAL_SESSION", null));
    act(() => auth.emit("SIGNED_IN", session("maria")));
    expect(mockReload).not.toHaveBeenCalled();
  });

  it.each(["/login", "/sign-up", "/confirm"])(
    "lets the form on %s finish without a reload",
    (route) => {
      const client = openTabWithDataOf("maria");
      nav.pathname = route;
      act(() => auth.emit("SIGNED_IN", session("carlos")));

      expect(mockReload).not.toHaveBeenCalled();
      expect(client.getQueryData(["profile"])).toBeUndefined();
      expect(mockRefresh).toHaveBeenCalledOnce();
    },
  );

  it("forgets the account on sign-out without a reload, which would loop on /logout", () => {
    const client = openTabWithDataOf("maria");
    act(() => auth.emit("SIGNED_OUT", null));

    expect(client.getQueryData(["profile"])).toBeUndefined();
    expect(mockRefresh).toHaveBeenCalledOnce();
    expect(mockReload).not.toHaveBeenCalled();
  });

  it("keeps the data when the same account refreshes its token or returns to the tab", () => {
    const client = openTabWithDataOf("maria");
    act(() => auth.emit("TOKEN_REFRESHED", session("maria")));
    act(() => auth.emit("SIGNED_IN", session("maria")));

    expect(client.getQueryData(["profile"])).toEqual({ email: "maria@example.test" });
    expect(mockRefresh).not.toHaveBeenCalled();
    expect(mockReload).not.toHaveBeenCalled();
  });
});

describe("the tab that leaves for another page as another user", () => {
  const changeFails = () => Promise.reject(new Error("offline"));
  const leaveAsCarlos = () =>
    act(() =>
      leaveAsAnotherUser(async () => auth.emit("SIGNED_IN", session("carlos")), "/portal/account"),
    );

  beforeEach(() => {
    vi.clearAllMocks();
    auth.listeners.clear();
    nav.pathname = "/admin/users";
  });
  afterEach(() => leaveAsAnotherUser(changeFails, "/").catch(() => undefined));

  it("goes straight there, and the old page is neither reloaded nor refreshed", async () => {
    openTabWithDataOf("maria");
    await leaveAsCarlos();

    expect(mockAssign).toHaveBeenCalledExactlyOnceWith("/portal/account");
    expect(mockReload).not.toHaveBeenCalled();
    expect(mockRefresh).not.toHaveBeenCalled();
  });

  it("reads nothing on the old page as the new user, who may have no access to it", async () => {
    openTabWithDataOf("maria");
    await act(async () => undefined);
    const heardBefore = auth.listeners.size;
    await leaveAsCarlos();

    expect(heardBefore).toBeGreaterThan(1);
    expect(auth.listeners.size).toBe(1);
  });

  it("stays, and still forgets the previous user, when the change fails", async () => {
    openTabWithDataOf("maria");
    await act(() => expect(leaveAsAnotherUser(changeFails, "/portal")).rejects.toThrow("offline"));
    expect(mockAssign).not.toHaveBeenCalled();

    act(() => auth.emit("SIGNED_IN", session("carlos")));
    expect(mockReload).toHaveBeenCalledOnce();
  });

  it("forgets the previous user when the change fails after it ended the session", async () => {
    const client = openTabWithDataOf("maria");
    const endsAndFails = async () => {
      auth.emit("SIGNED_OUT", null);
      throw new Error("offline");
    };
    await act(() => expect(leaveAsAnotherUser(endsAndFails, "/login")).rejects.toThrow("offline"));

    expect(client.getQueryData(["profile"])).toBeUndefined();
    expect(mockRefresh).toHaveBeenCalledOnce();
  });

  it("changes nothing while the page has unsaved changes", async () => {
    openTabWithDataOf("maria");
    render(<UnsavedChangesGuard isDirty />);
    await act(async () => undefined);
    const heardBefore = auth.listeners.size;
    const changeUser = vi.fn(async () => undefined);
    await act(() =>
      expect(leaveAsAnotherUser(changeUser, "/portal")).rejects.toMatchObject({
        code: "unsaved_changes",
      }),
    );

    expect(changeUser).not.toHaveBeenCalled();
    expect(mockAssign).not.toHaveBeenCalled();
    expect(auth.listeners.size).toBe(heardBefore);
  });
});
