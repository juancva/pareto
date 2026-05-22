/**
 * @priority P0
 * @domain auth
 * @covers LoginScreen: validation, submit, error display, navigation, double-submit, network error
 */
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";
import React from "react";

import { createClient } from "@pareto/db";

import LoginScreen from "@/app/(auth)/login";

const supabase = (createClient as jest.Mock)();
const mockSignIn = supabase.auth.signInWithPassword as jest.Mock;

const mockReplace = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  (require("expo-router").useRouter as jest.Mock).mockReturnValue({
    push: jest.fn(),
    replace: mockReplace,
    back: jest.fn(),
    canGoBack: jest.fn(() => false),
  });
  mockSignIn.mockResolvedValue({
    data: { session: { user: { id: "u1" } } },
    error: null,
  });
});

describe("LoginScreen", () => {
  it("renders email and password fields", () => {
    render(<LoginScreen />);
    expect(screen.getByPlaceholderText("you@example.com")).toBeOnTheScreen();
    expect(screen.getByPlaceholderText("Your password")).toBeOnTheScreen();
  });

  it("shows validation error for invalid email", async () => {
    render(<LoginScreen />);
    fireEvent.changeText(screen.getByPlaceholderText("you@example.com"), "not-an-email");
    fireEvent.changeText(screen.getByPlaceholderText("Your password"), "short");
    fireEvent.press(screen.getByText("Sign in"));

    await waitFor(() => {
      expect(screen.getByText(/valid email/i)).toBeOnTheScreen();
    });
    expect(mockSignIn).not.toHaveBeenCalled();
  });

  // S1-S15: navigation is handled by AuthGate in _layout.tsx after SIGNED_IN fires;
  // calling router.replace from handleSubmit would race with AuthGate.
  it("calls signInWithPassword on success and does NOT navigate directly (AuthGate handles it)", async () => {
    render(<LoginScreen />);
    fireEvent.changeText(screen.getByPlaceholderText("you@example.com"), "test@example.com");
    fireEvent.changeText(screen.getByPlaceholderText("Your password"), "ValidPass1!");
    fireEvent.press(screen.getByText("Sign in"));

    await waitFor(() => {
      expect(mockSignIn).toHaveBeenCalledWith({
        email: "test@example.com",
        password: "ValidPass1!",
      });
    });
    // AuthGate (not handleSubmit) triggers navigation; no direct router.replace expected
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("displays error message on auth failure", async () => {
    mockSignIn.mockResolvedValueOnce({
      data: { session: null },
      error: { message: "Invalid login credentials" },
    });

    render(<LoginScreen />);
    fireEvent.changeText(screen.getByPlaceholderText("you@example.com"), "test@example.com");
    fireEvent.changeText(screen.getByPlaceholderText("Your password"), "ValidPass1!");
    fireEvent.press(screen.getByText("Sign in"));

    await waitFor(() => {
      expect(screen.getByText(/invalid|wrong|incorrect/i)).toBeOnTheScreen();
    });
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("disables button during auth call (prevents double-submit)", async () => {
    let resolveSignIn: (value: unknown) => void = () => {
      throw new Error("resolveSignIn was never assigned: mockSignIn was not called");
    };
    mockSignIn.mockImplementationOnce(
      () => new Promise((resolve) => { resolveSignIn = resolve; })
    );

    render(<LoginScreen />);
    fireEvent.changeText(screen.getByPlaceholderText("you@example.com"), "test@example.com");
    fireEvent.changeText(screen.getByPlaceholderText("Your password"), "ValidPass1!");

    // Tap sign in
    fireEvent.press(screen.getByText("Sign in"));

    // Button should now be disabled (shows ActivityIndicator, no "Sign in" text)
    await waitFor(() => {
      expect(screen.queryByText("Sign in")).toBeNull();
    });
    expect(mockSignIn).toHaveBeenCalledTimes(1);

    // Resolve the pending call
    resolveSignIn!({
      data: { session: { user: { id: "u1" } } },
      error: null,
    });
    // S1-S15: button re-enables after success; AuthGate handles navigation (no router.replace)
    await waitFor(() => {
      expect(screen.getByText("Sign in")).toBeOnTheScreen();
    });
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("handles network rejection (promise throw, not Supabase error shape)", async () => {
    mockSignIn.mockRejectedValueOnce(new Error("Network request failed"));

    render(<LoginScreen />);
    fireEvent.changeText(screen.getByPlaceholderText("you@example.com"), "test@example.com");
    fireEvent.changeText(screen.getByPlaceholderText("Your password"), "ValidPass1!");
    fireEvent.press(screen.getByText("Sign in"));

    await waitFor(() => {
      expect(screen.getByText(/network|error|went wrong/i)).toBeOnTheScreen();
    });
    expect(mockReplace).not.toHaveBeenCalled();
  });
});
