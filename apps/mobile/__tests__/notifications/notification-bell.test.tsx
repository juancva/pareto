/**
 * @priority P1
 * @domain notifications
 * @covers NotificationBell: badge display, cap at 99+, navigation on press, undefined count
 */
import { render, screen, fireEvent } from "@testing-library/react-native";
import React from "react";

const mockPush = jest.fn();

jest.mock("@blueprint/hooks", () => ({
  useUnreadCount: jest.fn(() => ({ data: 5 })),
}));

import { NotificationBell } from "@/components/notification-bell";

beforeEach(() => {
  jest.clearAllMocks();
  (require("expo-router").useRouter as jest.Mock).mockReturnValue({
    push: mockPush,
    replace: jest.fn(),
    back: jest.fn(),
  });
});

describe("NotificationBell", () => {
  it("shows badge with unread count", () => {
    render(<NotificationBell />);
    expect(screen.getByText("5")).toBeOnTheScreen();
    expect(screen.getByLabelText(/5 unread/)).toBeOnTheScreen();
  });

  it("caps badge at 99+", () => {
    const { useUnreadCount } = require("@blueprint/hooks");
    (useUnreadCount as jest.Mock).mockReturnValueOnce({ data: 150 });

    render(<NotificationBell />);
    expect(screen.getByText("99+")).toBeOnTheScreen();
  });

  it("hides badge when count is 0", () => {
    const { useUnreadCount } = require("@blueprint/hooks");
    (useUnreadCount as jest.Mock).mockReturnValueOnce({ data: 0 });

    render(<NotificationBell />);
    expect(screen.queryByText("0")).not.toBeOnTheScreen();
    expect(screen.getByLabelText("Notifications")).toBeOnTheScreen();
  });

  it("hides badge when count is undefined (loading/error)", () => {
    const { useUnreadCount } = require("@blueprint/hooks");
    (useUnreadCount as jest.Mock).mockReturnValueOnce({ data: undefined });

    render(<NotificationBell />);
    expect(screen.queryByText("undefined")).toBeNull();
    expect(screen.getByLabelText("Notifications")).toBeOnTheScreen();
  });

  it("navigates to notifications on press", () => {
    render(<NotificationBell />);
    fireEvent.press(screen.getByLabelText(/notifications/i));
    expect(mockPush).toHaveBeenCalledWith("/(app)/notifications");
  });
});
