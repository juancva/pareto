/**
 * Unit tests for NotificationList a11y contract (audit-cert FE-C2 + FE-S6).
 * FE-C2: "Mark all read" button meets the 44px touch-target minimum (min-h-11).
 * FE-S6: each notification button has an accessible name announcing read/unread
 *        state + the click-to-mark action (not just the title).
 *
 * @priority P2
 * @type Unit
 * @critical-path No
 * @runtime <1s
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";

const { mockUseNotifications, mockUseMarkRead, mockUseMarkAllRead } = vi.hoisted(() => ({
  mockUseNotifications: vi.fn(),
  mockUseMarkRead: vi.fn(),
  mockUseMarkAllRead: vi.fn(),
}));

vi.mock("@pareto/hooks", () => ({
  useNotifications: mockUseNotifications,
  useMarkRead: mockUseMarkRead,
  useMarkAllRead: mockUseMarkAllRead,
}));

import { NotificationList } from "@/components/notifications/notification-list";

const baseNotification = {
  id: 1,
  type: "info" as const,
  title: "Welcome aboard",
  body: "Your account is ready.",
  isRead: false,
  createdAt: new Date().toISOString(),
};

beforeEach(() => {
  vi.clearAllMocks();
  mockUseMarkRead.mockReturnValue({ mutate: vi.fn() });
  mockUseMarkAllRead.mockReturnValue({ mutate: vi.fn(), isPending: false });
});

describe("NotificationList a11y (FE-C2, FE-S6)", () => {
  it("FE-C2: Mark all read button meets the 44px touch-target minimum", () => {
    mockUseNotifications.mockReturnValue({
      data: { notifications: [baseNotification] },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    });

    render(<NotificationList />);

    const markAll = screen.getByRole("button", { name: /mark all read/i });
    expect(markAll.className).toContain("min-h-11");
    expect(markAll.className).not.toContain("h-auto");
  });

  it("FE-S6: unread notification button announces state + action in its accessible name", () => {
    mockUseNotifications.mockReturnValue({
      data: { notifications: [baseNotification] },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    });

    render(<NotificationList />);

    const item = screen.getByRole("button", {
      name: /welcome aboard.*unread, click to mark as read/i,
    });
    expect(item).toBeInTheDocument();
  });

  it("FE-S6: read notification button announces read state", () => {
    mockUseNotifications.mockReturnValue({
      data: { notifications: [{ ...baseNotification, isRead: true }] },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    });

    render(<NotificationList />);

    const item = screen.getByRole("button", { name: /welcome aboard.*\(read\)/i });
    expect(item).toBeInTheDocument();
  });
});
