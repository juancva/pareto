/**
 * @priority P0
 * @domain auth
 * @covers LoginScreen: validation, submit, error display, navigation
 */
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";
import React from "react";

import { createClient } from "@blueprint/db";

import LoginScreen from "@/app/(auth)/login";

const supabase = (createClient as jest.Mock)();
const mockSignIn = supabase.auth.signInWithPassword as jest.Mock;

const mockReplace = jest.fn();
(require("expo-router").useRouter as jest.Mock).mockReturnValue({
  push: jest.fn(),
  replace: mockReplace,
  back: jest.fn(),
  canGoBack: jest.fn(() => false),
});

beforeEach(() => {
  jest.clearAllMocks();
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

  it("calls signInWithPassword and navigates on success", async () => {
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
    expect(mockReplace).toHaveBeenCalledWith("/(app)");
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
});
