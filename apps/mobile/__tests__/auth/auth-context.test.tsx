/**
 * @priority P0
 * @domain auth
 * @covers AuthProvider: getSession/onAuthStateChange race (Finding #5)
 *
 * Race scenario: onAuthStateChange("INITIAL_SESSION") fires BEFORE the
 * getSession() Promise resolves. Without the initialSessionFiredRef guard,
 * getSession() then overwrites the listener's fresh session with a stale
 * read, briefly flashing signed-out UI.
 */

// jest.setup.ts mocks @/lib/auth-context globally (only exports useAuth).
// This file tests the real AuthProvider, so we restore the actual module.
jest.unmock("@/lib/auth-context");

import { render, waitFor } from "@testing-library/react-native";
import React from "react";

import { createClient } from "@blueprint/db";
import { AuthProvider, useAuth } from "@/lib/auth-context";

const supabase = (createClient as jest.Mock)();
const mockGetSession = supabase.auth.getSession as jest.Mock;
const mockOnAuthStateChange = supabase.auth.onAuthStateChange as jest.Mock;

// Test component that reads auth state
function TestConsumer({ onSession }: { onSession: (s: unknown) => void }) {
  const { session, isLoading } = useAuth();
  React.useEffect(() => {
    if (!isLoading) onSession(session);
  }, [session, isLoading, onSession]);
  return null;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockOnAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: jest.fn() } } });
});

describe("AuthProvider — getSession/onAuthStateChange race (Finding #5)", () => {
  it("uses onAuthStateChange INITIAL_SESSION and ignores the late-resolving getSession", async () => {
    const LISTENER_SESSION = { user: { id: "fresh-user" }, access_token: "fresh-token" };
    const STALE_SESSION = { user: { id: "stale-user" }, access_token: "stale-token" };

    // getSession resolves AFTER onAuthStateChange fires
    let resolveGetSession!: (value: { data: { session: unknown } }) => void;
    const getSessionPromise = new Promise<{ data: { session: unknown } }>((resolve) => {
      resolveGetSession = resolve;
    });
    mockGetSession.mockReturnValue(getSessionPromise);

    // onAuthStateChange fires INITIAL_SESSION synchronously during registration
    mockOnAuthStateChange.mockImplementation(
      (cb: (event: string, session: unknown) => void) => {
        // Fire immediately (synchronous — SDK contract)
        cb("INITIAL_SESSION", LISTENER_SESSION);
        return { data: { subscription: { unsubscribe: jest.fn() } } };
      },
    );

    const sessionHistory: unknown[] = [];
    render(
      <AuthProvider>
        <TestConsumer onSession={(s) => sessionHistory.push(s)} />
      </AuthProvider>,
    );

    // Wait for INITIAL_SESSION to set isLoading = false
    await waitFor(() => expect(sessionHistory.length).toBeGreaterThan(0));

    // Now resolve getSession with the stale value — guard should discard it
    resolveGetSession({ data: { session: STALE_SESSION } });

    // Give React a tick to process any state update
    await new Promise((r) => setTimeout(r, 0));

    // The final session seen by consumers should be the listener's fresh session,
    // not the stale getSession value.
    const finalSession = sessionHistory[sessionHistory.length - 1] as { user: { id: string } } | null;
    expect(finalSession?.user?.id).toBe("fresh-user");
  });

  it("uses getSession result when onAuthStateChange has NOT fired INITIAL_SESSION yet", async () => {
    const GET_SESSION_VALUE = { user: { id: "persisted-user" }, access_token: "tok" };

    // getSession resolves immediately
    mockGetSession.mockResolvedValue({ data: { session: GET_SESSION_VALUE } });

    // onAuthStateChange DOES NOT fire INITIAL_SESSION (never calls cb)
    mockOnAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: jest.fn() } } });

    const sessionHistory: unknown[] = [];
    render(
      <AuthProvider>
        <TestConsumer onSession={(s) => sessionHistory.push(s)} />
      </AuthProvider>,
    );

    await waitFor(() => expect(sessionHistory.length).toBeGreaterThan(0));

    const finalSession = sessionHistory[sessionHistory.length - 1] as { user: { id: string } } | null;
    expect(finalSession?.user?.id).toBe("persisted-user");
  });
});
