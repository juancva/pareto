import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render } from "@testing-library/react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";

type AuthListener = (event: string, session: { user: { id: string } } | null) => void;

const { auth, mockRefresh } = vi.hoisted(() => ({
  auth: { emit: null as AuthListener | null },
  mockRefresh: vi.fn(),
}));

vi.mock("@repo/db", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  createClient: () => ({
    auth: {
      onAuthStateChange: (listener: AuthListener) => {
        auth.emit = listener;
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      },
    },
  }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mockRefresh }) }));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));

import { QueryProvider } from "@/components/providers/query-provider";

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
  act(() => auth.emit?.("INITIAL_SESSION", session(userId)));
  client.setQueryData(["profile"], { email: `${userId}@example.com` });
  return client;
}

describe("QueryProvider when the account changes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.emit = null;
  });

  it("forgets the previous account when another one signs in, here or on another tab", () => {
    const client = openTabWithDataOf("maria");
    act(() => auth.emit?.("SIGNED_IN", session("carlos")));

    expect(client.getQueryData(["profile"])).toBeUndefined();
    expect(mockRefresh).toHaveBeenCalledOnce();
  });

  it("forgets the account on sign-out", () => {
    const client = openTabWithDataOf("maria");
    act(() => auth.emit?.("SIGNED_OUT", null));

    expect(client.getQueryData(["profile"])).toBeUndefined();
    expect(mockRefresh).toHaveBeenCalledOnce();
  });

  it("keeps the data when the same account refreshes its token or returns to the tab", () => {
    const client = openTabWithDataOf("maria");
    act(() => auth.emit?.("TOKEN_REFRESHED", session("maria")));
    act(() => auth.emit?.("SIGNED_IN", session("maria")));

    expect(client.getQueryData(["profile"])).toEqual({ email: "maria@example.com" });
    expect(mockRefresh).not.toHaveBeenCalled();
  });
});
