/**
 * @priority P1
 * @domain admin
 * @covers AdminUsersScreen: loading state, error state, empty state, user list render, avatar initial
 */
import { render, screen, fireEvent } from "@testing-library/react-native";
import React from "react";

// Mock hooks BEFORE importing the screen
jest.mock("@blueprint/hooks", () => ({
  useAdminUsers: jest.fn(() => ({
    data: {
      data: [
        {
          id: "1",
          email: "admin@example.com",
          firstName: "Admin",
          lastName: "User",
          appRole: "admin",
          avatarUrl: null,
          createdAt: "2026-01-01T00:00:00Z",
        },
      ],
      total: 1,
      page: 1,
      page_size: 20,
      total_pages: 1,
    },
    isLoading: false,
    error: null,
    refetch: jest.fn(),
  })),
}));

jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
  SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
}));

import AdminUsersScreen from "@/app/(app)/admin/users";

beforeEach(() => {
  jest.clearAllMocks();
});

describe("AdminUsersScreen", () => {
  it("renders loading state", () => {
    const { useAdminUsers } = require("@blueprint/hooks");
    (useAdminUsers as jest.Mock).mockReturnValueOnce({
      data: null,
      isLoading: true,
      error: null,
      refetch: jest.fn(),
    });

    render(<AdminUsersScreen />);
    // When loading, user rows should not be visible
    expect(screen.queryByText("admin@example.com")).not.toBeOnTheScreen();
  });

  it("renders error state with retry button", () => {
    const mockRefetch = jest.fn();
    const { useAdminUsers } = require("@blueprint/hooks");
    (useAdminUsers as jest.Mock).mockReturnValueOnce({
      data: null,
      isLoading: false,
      error: new Error("Failed to fetch users"),
      refetch: mockRefetch,
    });

    render(<AdminUsersScreen />);
    expect(screen.getByText(/could not load users/i)).toBeOnTheScreen();
    fireEvent.press(screen.getByText("Retry"));
    expect(mockRefetch).toHaveBeenCalled();
  });

  it("renders empty state when no users", () => {
    const { useAdminUsers } = require("@blueprint/hooks");
    (useAdminUsers as jest.Mock).mockReturnValueOnce({
      data: { data: [], total: 0, page: 1, page_size: 20, total_pages: 0 },
      isLoading: false,
      error: null,
      refetch: jest.fn(),
    });

    render(<AdminUsersScreen />);
    expect(screen.getByText("No users found.")).toBeOnTheScreen();
  });

  it("renders user list with email, role badge, and join date", () => {
    render(<AdminUsersScreen />);
    expect(screen.getByText("admin@example.com")).toBeOnTheScreen();
    // Role badge text (rendered twice: inline row + badge)
    expect(screen.getAllByText("admin").length).toBeGreaterThanOrEqual(1);
    // Join date rendered from createdAt
    expect(screen.getByText(/joined/i)).toBeOnTheScreen();
  });

  it("renders avatar initial from first name", () => {
    render(<AdminUsersScreen />);
    // First letter of firstName "Admin" -> "A"
    expect(screen.getByText("A")).toBeOnTheScreen();
  });

  it("renders avatar initial from email when firstName is absent", () => {
    const { useAdminUsers } = require("@blueprint/hooks");
    (useAdminUsers as jest.Mock).mockReturnValueOnce({
      data: {
        data: [
          {
            id: "2",
            email: "grace@example.com",
            firstName: null,
            lastName: null,
            appRole: "user",
            avatarUrl: null,
            createdAt: "2026-02-15T00:00:00Z",
          },
        ],
        total: 1,
        page: 1,
        page_size: 20,
        total_pages: 1,
      },
      isLoading: false,
      error: null,
      refetch: jest.fn(),
    });

    render(<AdminUsersScreen />);
    // First letter of email "grace@example.com" -> "G"
    expect(screen.getByText("G")).toBeOnTheScreen();
  });
});
