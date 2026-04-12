/**
 * @priority P1
 * @domain dashboard
 * @covers DashboardScreen: loading state, error state, welcome card, stat cards, quick actions, navigation
 */
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";
import React from "react";

// Mock hooks BEFORE importing the screen
const mockPush = jest.fn();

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
}));

jest.mock("expo-router", () => ({
  useRouter: jest.fn(() => ({
    push: mockPush,
    replace: jest.fn(),
    back: jest.fn(),
  })),
  useSegments: jest.fn(() => []),
  Slot: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
  SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock("lucide-react-native", () => {
  const MockIcon = () => null;
  return {
    Bell: MockIcon,
    PenLine: MockIcon,
    Users: MockIcon,
  };
});

import DashboardScreen from "@/app/(app)/index";

beforeEach(() => {
  jest.clearAllMocks();
  mockPush.mockReset();
});

describe("DashboardScreen", () => {
  it("renders loading state (ActivityIndicator) when profile is loading", () => {
    const { useProfile } = require("@blueprint/hooks");
    (useProfile as jest.Mock).mockReturnValueOnce({
      data: null,
      isLoading: true,
      error: null,
      refetch: jest.fn(),
    });

    render(<DashboardScreen />);
    // When loading, quick actions and stat cards should not be visible
    expect(screen.queryByText("Edit profile")).not.toBeOnTheScreen();
    expect(screen.queryByText("View notifications")).not.toBeOnTheScreen();
  });

  it("renders error state with retry button when profile errors", () => {
    const mockRefetch = jest.fn();
    const { useProfile } = require("@blueprint/hooks");
    (useProfile as jest.Mock).mockReturnValueOnce({
      data: null,
      isLoading: false,
      error: new Error("Network error"),
      refetch: mockRefetch,
    });

    render(<DashboardScreen />);
    expect(screen.getByText(/could not load dashboard/i)).toBeOnTheScreen();
    fireEvent.press(screen.getByText("Retry"));
    expect(mockRefetch).toHaveBeenCalled();
  });

  it("renders welcome card with user's first name", () => {
    render(<DashboardScreen />);
    // DashboardWelcomeCard reads profile and shows first name
    expect(screen.getByText(/Ada/)).toBeOnTheScreen();
  });

  it("renders stat cards for Notifications and Team", () => {
    render(<DashboardScreen />);
    expect(screen.getByText("Notifications")).toBeOnTheScreen();
    expect(screen.getByText("Team")).toBeOnTheScreen();
  });

  it("renders quick action buttons for Edit profile and View notifications", () => {
    render(<DashboardScreen />);
    expect(screen.getByText("Edit profile")).toBeOnTheScreen();
    expect(screen.getByText("View notifications")).toBeOnTheScreen();
  });

  it("navigates to account screen when Edit profile is pressed", () => {
    render(<DashboardScreen />);
    fireEvent.press(screen.getByLabelText("Edit profile"));
    expect(mockPush).toHaveBeenCalledWith("/(app)/account");
  });

  it("navigates to notifications screen when View notifications is pressed", () => {
    render(<DashboardScreen />);
    fireEvent.press(screen.getByLabelText("View notifications"));
    expect(mockPush).toHaveBeenCalledWith("/(app)/notifications");
  });
});
