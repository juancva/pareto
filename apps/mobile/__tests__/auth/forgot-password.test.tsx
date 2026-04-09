/**
 * @priority P0
 * @domain auth
 * @covers ForgotPasswordScreen: validation, submit, confirmation, error display
 */
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";
import React from "react";

import { createClient } from "@blueprint/db";

import ForgotPasswordScreen from "@/app/(auth)/forgot-password";

const supabase = (createClient as jest.Mock)();
const mockResetPassword = supabase.auth.resetPasswordForEmail as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  mockResetPassword.mockResolvedValue({ error: null });
});

describe("ForgotPasswordScreen", () => {
  it("renders email field and submit button", () => {
    render(<ForgotPasswordScreen />);
    expect(screen.getByPlaceholderText("you@example.com")).toBeOnTheScreen();
    expect(screen.getByText("Send reset link")).toBeOnTheScreen();
  });

  it("shows validation error for invalid email", async () => {
    render(<ForgotPasswordScreen />);
    fireEvent.changeText(screen.getByPlaceholderText("you@example.com"), "bad-email");
    fireEvent.press(screen.getByText("Send reset link"));

    await waitFor(() => {
      expect(screen.getByText(/valid email/i)).toBeOnTheScreen();
    });
    expect(mockResetPassword).not.toHaveBeenCalled();
  });

  it("calls resetPasswordForEmail and shows confirmation", async () => {
    render(<ForgotPasswordScreen />);
    fireEvent.changeText(screen.getByPlaceholderText("you@example.com"), "test@example.com");
    fireEvent.press(screen.getByText("Send reset link"));

    await waitFor(() => {
      expect(mockResetPassword).toHaveBeenCalledWith(
        "test@example.com",
        expect.objectContaining({ redirectTo: expect.any(String) })
      );
    });
    expect(screen.getByText(/check your inbox/i)).toBeOnTheScreen();
  });

  it("displays error on API failure", async () => {
    mockResetPassword.mockResolvedValueOnce({
      error: { message: "Rate limit exceeded" },
    });

    render(<ForgotPasswordScreen />);
    fireEvent.changeText(screen.getByPlaceholderText("you@example.com"), "test@example.com");
    fireEvent.press(screen.getByText("Send reset link"));

    await waitFor(() => {
      expect(screen.getByText(/rate|limit|error|wrong/i)).toBeOnTheScreen();
    });
  });
});
