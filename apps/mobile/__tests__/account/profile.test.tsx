/**
 * @priority P1
 * @domain account
 * @covers AccountScreen: loading state, profile render, edit fields, save, error
 */
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";
import React from "react";

// Mock hooks before importing the screen
const mockMutateAsync = jest.fn().mockResolvedValue({});
jest.mock("@blueprint/hooks", () => ({
  useProfile: jest.fn(() => ({
    data: {
      firstName: "Ada",
      lastName: "Lovelace",
      timezone: "America/New_York",
      avatarUrl: null,
    },
    isLoading: false,
    error: null,
    refetch: jest.fn(),
  })),
  useUpdateProfile: jest.fn(() => ({
    mutateAsync: mockMutateAsync,
    isPending: false,
  })),
}));

jest.mock("@/lib/storage/avatar.native", () => ({
  pickAndUploadAvatar: jest.fn().mockResolvedValue({ ok: false, cancelled: true }),
}));

jest.mock("@/lib/env", () => ({
  env: { EXPO_PUBLIC_SUPABASE_URL: "http://localhost:54321" },
}));

import AccountScreen from "@/app/(app)/account";

beforeEach(() => {
  jest.clearAllMocks();
  mockMutateAsync.mockResolvedValue({});
});

describe("AccountScreen", () => {
  it("renders profile fields with initial data", () => {
    render(<AccountScreen />);
    expect(screen.getByDisplayValue("Ada")).toBeOnTheScreen();
    expect(screen.getByDisplayValue("Lovelace")).toBeOnTheScreen();
    expect(screen.getByDisplayValue("America/New_York")).toBeOnTheScreen();
  });

  it("calls updateProfile.mutateAsync on save", async () => {
    render(<AccountScreen />);
    const firstNameInput = screen.getByDisplayValue("Ada");
    fireEvent(firstNameInput, "focus");
    fireEvent.changeText(firstNameInput, "Grace");
    fireEvent.press(screen.getByText("Save changes"));

    await waitFor(() => {
      expect(mockMutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({ firstName: "Grace" })
      );
    });
    expect(screen.getByText("Saved.")).toBeOnTheScreen();
  });

  it("displays error on save failure", async () => {
    mockMutateAsync.mockRejectedValueOnce(new Error("Network error"));

    render(<AccountScreen />);
    fireEvent.press(screen.getByText("Save changes"));

    await waitFor(() => {
      expect(screen.getByText(/could not save your changes/i)).toBeOnTheScreen();
    });
  });

  it("shows loading state", () => {
    const { useProfile } = require("@blueprint/hooks");
    (useProfile as jest.Mock).mockReturnValueOnce({
      data: null,
      isLoading: true,
      error: null,
      refetch: jest.fn(),
    });

    render(<AccountScreen />);
    // ActivityIndicator does not render accessible text, but screen should not show form fields
    expect(screen.queryByDisplayValue("Ada")).not.toBeOnTheScreen();
  });

  it("shows error state with retry button", () => {
    const mockRefetch = jest.fn();
    const { useProfile } = require("@blueprint/hooks");
    (useProfile as jest.Mock).mockReturnValueOnce({
      data: null,
      isLoading: false,
      error: new Error("Failed"),
      refetch: mockRefetch,
    });

    render(<AccountScreen />);
    expect(screen.getByText(/could not load/i)).toBeOnTheScreen();
    fireEvent.press(screen.getByText("Retry"));
    expect(mockRefetch).toHaveBeenCalled();
  });
});
