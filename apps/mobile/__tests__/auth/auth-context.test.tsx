/**
 * @priority P0
 * @domain auth
 * @covers AuthProvider: session lifecycle, isLoading, onAuthStateChange state
 *   transitions, AppState background refresh, subscription cleanup, and the
 *   getSession/onAuthStateChange race guard (Finding #5).
 *
 * Race scenario (Finding #5): onAuthStateChange("INITIAL_SESSION") fires BEFORE
 * the getSession() Promise resolves. Without the initialSessionFiredRef guard,
 * getSession() overwrites the listener's fresh session with a stale read,
 * briefly flashing signed-out UI.
 *
 * Public surface tested (Pocock: "interface IS the test surface"):
 *   - <AuthProvider> component
 *   - useAuth() -> { session, isLoading, signOut }
 */

// jest.setup.ts mocks @/lib/auth-context globally (only exports useAuth).
// This file tests the real AuthProvider, so we restore the actual module.
jest.unmock("@/lib/auth-context");

import { render, act, waitFor } from "@testing-library/react-native";
import React from "react";
import { AppState, type AppStateStatus } from "react-native";

import { createClient } from "@blueprint/db";
import { AuthProvider, useAuth } from "@/lib/auth-context";

const supabase = (createClient as jest.Mock)();
const mockGetSession = supabase.auth.getSession as jest.Mock;
const mockOnAuthStateChange = supabase.auth.onAuthStateChange as jest.Mock;
const mockStartAutoRefresh = supabase.auth.startAutoRefresh as jest.Mock;
const mockStopAutoRefresh = supabase.auth.stopAutoRefresh as jest.Mock;
const mockSignOut = supabase.auth.signOut as jest.Mock;

const FAKE_SESSION = {
  user: { id: "user-123", email: "maria@example.com" },
  access_token: "tok-abc",
};

function TestConsumer({
  onRender,
}: {
  onRender: (state: { session: unknown; isLoading: boolean }) => void;
}) {
  const { session, isLoading } = useAuth();
  React.useEffect(() => {
    onRender({ session, isLoading });
  });
  return null;
}

let appStateCallback: ((state: AppStateStatus) => void) | null = null;
let appStateSubscription: { remove: jest.Mock };

beforeEach(() => {
  jest.clearAllMocks();

  appStateSubscription = { remove: jest.fn() };
  appStateCallback = null;

  jest.spyOn(AppState, "addEventListener").mockImplementation(
    (_event: string, cb: (state: AppStateStatus) => void) => {
      appStateCallback = cb;
      return appStateSubscription as ReturnType<typeof AppState.addEventListener>;
    }
  );

  mockGetSession.mockResolvedValue({ data: { session: null } });
  mockOnAuthStateChange.mockReturnValue({
    data: { subscription: { unsubscribe: jest.fn() } },
  });
  mockStartAutoRefresh.mockResolvedValue(undefined);
  mockStopAutoRefresh.mockResolvedValue(undefined);
  mockSignOut.mockResolvedValue({ error: null });
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe("AuthProvider — initial mount with no session", () => {
  it("starts with isLoading=true, then resolves to session=null", async () => {
    let resolveGetSession!: (v: { data: { session: null } }) => void;
    mockGetSession.mockReturnValue(
      new Promise((resolve) => {
        resolveGetSession = resolve;
      })
    );

    const states: { session: unknown; isLoading: boolean }[] = [];
    render(
      <AuthProvider>
        <TestConsumer onRender={(s) => states.push({ ...s })} />
      </AuthProvider>
    );

    expect(states.some((s) => s.isLoading === true)).toBe(true);

    await act(async () => {
      resolveGetSession({ data: { session: null } });
    });

    const lastState = states[states.length - 1];
    expect(lastState.isLoading).toBe(false);
    expect(lastState.session).toBeNull();
  });
});

describe("AuthProvider — initial mount with existing session", () => {
  it("resolves session from getSession when INITIAL_SESSION does not fire", async () => {
    mockGetSession.mockResolvedValue({ data: { session: FAKE_SESSION } });

    const states: { session: unknown; isLoading: boolean }[] = [];
    render(
      <AuthProvider>
        <TestConsumer onRender={(s) => states.push({ ...s })} />
      </AuthProvider>
    );

    await waitFor(() => {
      const last = states[states.length - 1];
      expect(last.isLoading).toBe(false);
      expect(last.session).toEqual(FAKE_SESSION);
    });
  });
});

describe("AuthProvider — onAuthStateChange state transitions", () => {
  it("updates session to signed-in when SIGNED_IN event fires", async () => {
    mockGetSession.mockResolvedValue({ data: { session: null } });

    let authCallback!: (event: string, session: unknown) => void;
    mockOnAuthStateChange.mockImplementation(
      (cb: (event: string, session: unknown) => void) => {
        authCallback = cb;
        return { data: { subscription: { unsubscribe: jest.fn() } } };
      }
    );

    const states: { session: unknown; isLoading: boolean }[] = [];
    render(
      <AuthProvider>
        <TestConsumer onRender={(s) => states.push({ ...s })} />
      </AuthProvider>
    );

    await waitFor(() => {
      const last = states[states.length - 1];
      return last.isLoading === false;
    });

    await act(async () => {
      authCallback("SIGNED_IN", FAKE_SESSION);
    });

    const last = states[states.length - 1];
    expect(last.session).toEqual(FAKE_SESSION);
  });

  it("clears session when SIGNED_OUT event fires", async () => {
    mockGetSession.mockResolvedValue({ data: { session: FAKE_SESSION } });

    let authCallback!: (event: string, session: unknown) => void;
    mockOnAuthStateChange.mockImplementation(
      (cb: (event: string, session: unknown) => void) => {
        authCallback = cb;
        return { data: { subscription: { unsubscribe: jest.fn() } } };
      }
    );

    const states: { session: unknown; isLoading: boolean }[] = [];
    render(
      <AuthProvider>
        <TestConsumer onRender={(s) => states.push({ ...s })} />
      </AuthProvider>
    );

    await waitFor(() => {
      const last = states[states.length - 1];
      return last.isLoading === false;
    });

    await act(async () => {
      authCallback("SIGNED_OUT", null);
    });

    const last = states[states.length - 1];
    expect(last.session).toBeNull();
  });
});

describe("AuthProvider — cleanup on unmount", () => {
  it("calls subscription.unsubscribe() when provider unmounts", async () => {
    const mockUnsubscribe = jest.fn();
    mockOnAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe: mockUnsubscribe } },
    });
    mockGetSession.mockResolvedValue({ data: { session: null } });

    const { unmount } = render(
      <AuthProvider>
        <TestConsumer onRender={jest.fn()} />
      </AuthProvider>
    );

    await waitFor(() => expect(mockGetSession).toHaveBeenCalled());

    unmount();

    expect(mockUnsubscribe).toHaveBeenCalledTimes(1);
  });

  it("removes AppState listener when provider unmounts", async () => {
    mockGetSession.mockResolvedValue({ data: { session: null } });

    const { unmount } = render(
      <AuthProvider>
        <TestConsumer onRender={jest.fn()} />
      </AuthProvider>
    );

    await waitFor(() => expect(mockGetSession).toHaveBeenCalled());

    unmount();

    expect(appStateSubscription.remove).toHaveBeenCalledTimes(1);
  });
});

describe("AuthProvider — AppState background/active refresh", () => {
  it("calls startAutoRefresh when app becomes active and session is present", async () => {
    mockGetSession.mockResolvedValue({ data: { session: FAKE_SESSION } });

    let authCallback!: (event: string, session: unknown) => void;
    mockOnAuthStateChange.mockImplementation(
      (cb: (event: string, session: unknown) => void) => {
        authCallback = cb;
        return { data: { subscription: { unsubscribe: jest.fn() } } };
      }
    );

    render(
      <AuthProvider>
        <TestConsumer onRender={jest.fn()} />
      </AuthProvider>
    );

    await waitFor(() => expect(mockGetSession).toHaveBeenCalled());

    // Ensure session is reflected via onAuthStateChange
    await act(async () => {
      authCallback("SIGNED_IN", FAKE_SESSION);
    });

    await act(async () => {
      appStateCallback!("active");
    });

    expect(mockStartAutoRefresh).toHaveBeenCalled();
  });

  it("calls stopAutoRefresh when app goes to background and session is present", async () => {
    mockGetSession.mockResolvedValue({ data: { session: FAKE_SESSION } });

    let authCallback!: (event: string, session: unknown) => void;
    mockOnAuthStateChange.mockImplementation(
      (cb: (event: string, session: unknown) => void) => {
        authCallback = cb;
        return { data: { subscription: { unsubscribe: jest.fn() } } };
      }
    );

    render(
      <AuthProvider>
        <TestConsumer onRender={jest.fn()} />
      </AuthProvider>
    );

    await waitFor(() => expect(mockGetSession).toHaveBeenCalled());

    await act(async () => {
      authCallback("SIGNED_IN", FAKE_SESSION);
    });

    await act(async () => {
      appStateCallback!("background");
    });

    expect(mockStopAutoRefresh).toHaveBeenCalled();
  });

  it("skips refresh when app becomes active but there is no session", async () => {
    mockGetSession.mockResolvedValue({ data: { session: null } });

    render(
      <AuthProvider>
        <TestConsumer onRender={jest.fn()} />
      </AuthProvider>
    );

    await waitFor(() => expect(mockGetSession).toHaveBeenCalled());

    await act(async () => {
      appStateCallback!("active");
    });

    expect(mockStartAutoRefresh).not.toHaveBeenCalled();
  });
});

describe("AuthProvider — INITIAL_SESSION race guard (Finding #5)", () => {
  it("uses onAuthStateChange INITIAL_SESSION and ignores the late-resolving getSession", async () => {
    const LISTENER_SESSION = { user: { id: "fresh-user" }, access_token: "fresh-token" };
    const STALE_SESSION = { user: { id: "stale-user" }, access_token: "stale-token" };

    let resolveGetSession!: (value: { data: { session: unknown } }) => void;
    const getSessionPromise = new Promise<{ data: { session: unknown } }>((resolve) => {
      resolveGetSession = resolve;
    });
    mockGetSession.mockReturnValue(getSessionPromise);

    mockOnAuthStateChange.mockImplementation(
      (cb: (event: string, session: unknown) => void) => {
        cb("INITIAL_SESSION", LISTENER_SESSION);
        return { data: { subscription: { unsubscribe: jest.fn() } } };
      }
    );

    const sessionHistory: unknown[] = [];
    render(
      <AuthProvider>
        <TestConsumer onRender={(s) => sessionHistory.push(s)} />
      </AuthProvider>
    );

    await waitFor(() => expect(sessionHistory.length).toBeGreaterThan(0));

    resolveGetSession({ data: { session: STALE_SESSION } });

    await new Promise((r) => setTimeout(r, 0));

    const finalState = sessionHistory[sessionHistory.length - 1] as {
      session: { user: { id: string } } | null;
      isLoading: boolean;
    };
    expect(finalState.session?.user?.id).toBe("fresh-user");
  });

  it("uses getSession result when INITIAL_SESSION has not fired", async () => {
    const GET_SESSION_VALUE = { user: { id: "persisted-user" }, access_token: "tok" };

    mockGetSession.mockResolvedValue({ data: { session: GET_SESSION_VALUE } });
    mockOnAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: jest.fn() } } });

    const states: { session: unknown; isLoading: boolean }[] = [];
    render(
      <AuthProvider>
        <TestConsumer onRender={(s) => states.push({ ...s })} />
      </AuthProvider>
    );

    await waitFor(() => {
      const last = states[states.length - 1] as {
        session: { user: { id: string } } | null;
        isLoading: boolean;
      };
      expect(last.isLoading).toBe(false);
      expect(last.session?.user?.id).toBe("persisted-user");
    });
  });
});
