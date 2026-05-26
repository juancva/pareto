/**
 * @priority P0
 * @domain auth
 * @covers SignUpScreen: validation, password match, submit, duplicate detection, network error, welcome-email trigger
 */
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";
import React from "react";

import { createClient } from "@pareto/db";

import SignUpScreen from "@/app/(auth)/sign-up";

// Mock @pareto/utils so triggerWelcomeEmail is a controllable spy.
// This mirrors how @pareto/db is mocked: jest auto-mock at module level.
const mockTriggerWelcomeEmail = jest.fn().mockResolvedValue({ ok: true });
jest.mock("@pareto/utils", () => ({
  ...jest.requireActual("@pareto/utils"),
  triggerWelcomeEmail: (...args: unknown[]) => mockTriggerWelcomeEmail(...args),
}));

const supabase = (createClient as jest.Mock)();
const mockSignUp = supabase.auth.signUp as jest.Mock;

const mockReplace = jest.fn();

const ACCESS_TOKEN = "test-access-token-abc";

beforeEach(() => {
  jest.clearAllMocks();
  (require("expo-router").useRouter as jest.Mock).mockReturnValue({
    push: jest.fn(),
    replace: mockReplace,
    back: jest.fn(),
    canGoBack: jest.fn(() => false),
  });
  mockSignUp.mockResolvedValue({
    data: {
      user: { id: "u1", identities: [{ id: "1" }] },
      session: { user: { id: "u1" }, access_token: ACCESS_TOKEN },
    },
    error: null,
  });
});

describe("SignUpScreen", () => {
  it("renders all three fields", () => {
    render(<SignUpScreen />);
    expect(screen.getByPlaceholderText("you@example.com")).toBeOnTheScreen();
    expect(screen.getByPlaceholderText("Create a strong password")).toBeOnTheScreen();
    expect(screen.getByPlaceholderText("Re-enter your password")).toBeOnTheScreen();
  });

  it("shows validation error when passwords do not match", async () => {
    render(<SignUpScreen />);
    fireEvent.changeText(screen.getByPlaceholderText("you@example.com"), "new@test.com");
    fireEvent.changeText(screen.getByPlaceholderText("Create a strong password"), "ValidPass1!");
    fireEvent.changeText(screen.getByPlaceholderText("Re-enter your password"), "Different1!");
    fireEvent.press(screen.getByRole("button", { name: /create account/i }));

    await waitFor(() => {
      expect(screen.getByText(/match/i)).toBeOnTheScreen();
    });
    expect(mockSignUp).not.toHaveBeenCalled();
  });

  it("calls signUp and navigates on success", async () => {
    render(<SignUpScreen />);
    fireEvent.changeText(screen.getByPlaceholderText("you@example.com"), "new@test.com");
    fireEvent.changeText(screen.getByPlaceholderText("Create a strong password"), "ValidPass1!");
    fireEvent.changeText(screen.getByPlaceholderText("Re-enter your password"), "ValidPass1!");
    fireEvent.press(screen.getByRole("button", { name: /create account/i }));

    await waitFor(() => {
      expect(mockSignUp).toHaveBeenCalledWith({
        email: "new@test.com",
        password: "ValidPass1!",
      });
    });
    expect(mockReplace).toHaveBeenCalledWith("/(app)");
  });

  it("detects silent duplicate user (empty identities)", async () => {
    mockSignUp.mockResolvedValueOnce({
      data: { user: { id: "u1", identities: [] }, session: null },
      error: null,
    });

    render(<SignUpScreen />);
    fireEvent.changeText(screen.getByPlaceholderText("you@example.com"), "dupe@test.com");
    fireEvent.changeText(screen.getByPlaceholderText("Create a strong password"), "ValidPass1!");
    fireEvent.changeText(screen.getByPlaceholderText("Re-enter your password"), "ValidPass1!");
    fireEvent.press(screen.getByRole("button", { name: /create account/i }));

    await waitFor(() => {
      expect(screen.getByText(/already|registered|exists/i)).toBeOnTheScreen();
    });
  });

  it("handles network rejection (promise throw)", async () => {
    mockSignUp.mockRejectedValueOnce(new Error("Network request failed"));

    render(<SignUpScreen />);
    fireEvent.changeText(screen.getByPlaceholderText("you@example.com"), "new@test.com");
    fireEvent.changeText(screen.getByPlaceholderText("Create a strong password"), "ValidPass1!");
    fireEvent.changeText(screen.getByPlaceholderText("Re-enter your password"), "ValidPass1!");
    fireEvent.press(screen.getByRole("button", { name: /create account/i }));

    await waitFor(() => {
      expect(screen.getByText(/network|error|went wrong/i)).toBeOnTheScreen();
    });
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("triggers welcome email with access token after successful signup", async () => {
    // The production guard (`if (data.session?.access_token && siteUrl)`) requires
    // EXPO_PUBLIC_SITE_URL to be set; it is intentionally undefined in unforked
    // templates to avoid pointing the call at "undefined/api/...".
    // Set it here to encode the contract when the variable IS configured.
    const originalSiteUrl = process.env.EXPO_PUBLIC_SITE_URL;
    process.env.EXPO_PUBLIC_SITE_URL = "https://app.test";
    try {
      render(<SignUpScreen />);
      fireEvent.changeText(screen.getByPlaceholderText("you@example.com"), "new@test.com");
      fireEvent.changeText(screen.getByPlaceholderText("Create a strong password"), "ValidPass1!");
      fireEvent.changeText(screen.getByPlaceholderText("Re-enter your password"), "ValidPass1!");
      fireEvent.press(screen.getByRole("button", { name: /create account/i }));

      await waitFor(() => {
        expect(mockReplace).toHaveBeenCalledWith("/(app)");
      });
      expect(mockTriggerWelcomeEmail).toHaveBeenCalledWith(ACCESS_TOKEN, "https://app.test");
    } finally {
      process.env.EXPO_PUBLIC_SITE_URL = originalSiteUrl;
    }
  });

  it("does NOT trigger welcome email when EXPO_PUBLIC_SITE_URL is unset", async () => {
    // Encodes the guard in sign-up.tsx lines ~90-95: forks that have not yet
    // configured EXPO_PUBLIC_SITE_URL must not fire a welcome call at
    // "undefined/api/..." and produce a broken request.
    const originalSiteUrl = process.env.EXPO_PUBLIC_SITE_URL;
    delete process.env.EXPO_PUBLIC_SITE_URL;
    try {
      render(<SignUpScreen />);
      fireEvent.changeText(screen.getByPlaceholderText("you@example.com"), "new@test.com");
      fireEvent.changeText(screen.getByPlaceholderText("Create a strong password"), "ValidPass1!");
      fireEvent.changeText(screen.getByPlaceholderText("Re-enter your password"), "ValidPass1!");
      fireEvent.press(screen.getByRole("button", { name: /create account/i }));

      await waitFor(() => {
        expect(mockReplace).toHaveBeenCalledWith("/(app)");
      });
      expect(mockTriggerWelcomeEmail).not.toHaveBeenCalled();
    } finally {
      process.env.EXPO_PUBLIC_SITE_URL = originalSiteUrl;
    }
  });

  it("does NOT trigger welcome email when signup fails", async () => {
    mockSignUp.mockResolvedValueOnce({
      data: { user: null, session: null },
      error: { message: "Signup failed", code: "unexpected_failure" },
    });

    render(<SignUpScreen />);
    fireEvent.changeText(screen.getByPlaceholderText("you@example.com"), "new@test.com");
    fireEvent.changeText(screen.getByPlaceholderText("Create a strong password"), "ValidPass1!");
    fireEvent.changeText(screen.getByPlaceholderText("Re-enter your password"), "ValidPass1!");
    fireEvent.press(screen.getByRole("button", { name: /create account/i }));

    await waitFor(() => {
      expect(mockReplace).not.toHaveBeenCalled();
    });
    expect(mockTriggerWelcomeEmail).not.toHaveBeenCalled();
  });
});
