import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render } from "@testing-library/react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";

type Session = { user: { id: string } } | null;
type AuthListener = (event: string, session: Session) => void;

const { auth, nav, mockRefresh, mockChannel } = vi.hoisted(() => {
  const listeners = new Set<AuthListener>();
  const emit: AuthListener = (event, session) => listeners.forEach((hear) => hear(event, session));
  return {
    auth: { listeners, emit, storedSession: null as Session },
    nav: { pathname: "/portal" },
    mockRefresh: vi.fn(),
    mockChannel: vi.fn(() => {
      const channel = { on: () => channel, subscribe: () => channel };
      return channel;
    }),
  };
});

vi.mock("@repo/db", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  forgetRealtimeUser: vi.fn(),
  createClient: () => ({
    channel: mockChannel,
    removeChannel: vi.fn(),
    rpc: async () => ({ data: null, error: null }),
    auth: {
      getSession: () => Promise.resolve({ data: { session: auth.storedSession }, error: null }),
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
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));

import { QueryProvider } from "@/components/providers/query-provider";

const mockReload = vi.fn();
Object.defineProperty(window, "location", {
  value: {
    reload: mockReload,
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

it("listens for changes on every page", () => {
  render(<QueryProvider>screen</QueryProvider>);
  expect(mockChannel).toHaveBeenCalledWith("public", expect.anything());
});

describe("QueryProvider when the account changes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.listeners.clear();
    auth.storedSession = null;
    nav.pathname = "/portal";
  });

  it("reloads the page when another account signs in, so no mounted screen keeps the old data", () => {
    openTabWithDataOf("maria");
    act(() => auth.emit("SIGNED_IN", session("carlos")));

    expect(mockReload).toHaveBeenCalledOnce();
  });

  it("reloads when the server had set the first session without telling the browser", async () => {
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

    act(() => auth.emit("SIGNED_IN", session("carlos")));
    expect(mockReload).toHaveBeenCalledOnce();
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
