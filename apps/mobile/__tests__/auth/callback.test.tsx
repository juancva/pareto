/**
 * @priority P0
 * @domain auth
 * @covers OAuthCallbackScreen: redirect logic based on session/isLoading state
 *
 * The callback screen is a thin routing shim: it reads auth state from
 * useAuth() and navigates once isLoading resolves. It does NOT call
 * exchangeCodeForSession directly (that happens inside the PKCE flow in
 * lib/auth/oauth.ts before the deep link routes here).
 *
 * Public surface (Pocock: "interface IS the test surface"):
 *   - Render behavior while isLoading
 *   - Navigation to /(app) when session is present
 *   - Navigation to /(auth)/login when session is absent
 */
import { render, waitFor } from "@testing-library/react-native";
import React from "react";

import OAuthCallbackScreen from "@/app/(auth)/auth/callback";

const mockUseAuth = require("@/lib/auth-context").useAuth as jest.Mock;
const mockReplace = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  (require("expo-router").useRouter as jest.Mock).mockReturnValue({
    push: jest.fn(),
    replace: mockReplace,
    back: jest.fn(),
    canGoBack: jest.fn(() => false),
  });
});

describe("OAuthCallbackScreen", () => {
  it("shows loading indicator while auth state is resolving", () => {
    mockUseAuth.mockReturnValue({
      session: null,
      isLoading: true,
      signOut: jest.fn(),
    });

    const { getByLabelText } = render(<OAuthCallbackScreen />);

    expect(getByLabelText("Completing sign-in")).toBeTruthy();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("navigates to /(app) when session is present and loading is done", async () => {
    mockUseAuth.mockReturnValue({
      session: { user: { id: "user-456", email: "sofia@example.com" } },
      isLoading: false,
      signOut: jest.fn(),
    });

    render(<OAuthCallbackScreen />);

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith("/(app)");
    });
  });

  it("navigates to /(auth)/login when loading resolves with no session", async () => {
    mockUseAuth.mockReturnValue({
      session: null,
      isLoading: false,
      signOut: jest.fn(),
    });

    render(<OAuthCallbackScreen />);

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith("/(auth)/login");
    });
  });

  it("does not navigate while still loading, then navigates after session appears", async () => {
    const authState = {
      session: null as unknown,
      isLoading: true,
      signOut: jest.fn(),
    };
    mockUseAuth.mockImplementation(() => ({ ...authState }));

    const { rerender } = render(<OAuthCallbackScreen />);

    expect(mockReplace).not.toHaveBeenCalled();

    authState.session = { user: { id: "user-789" } };
    authState.isLoading = false;

    rerender(<OAuthCallbackScreen />);

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith("/(app)");
    });
  });
});
