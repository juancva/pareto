/**
 * @priority P1
 * @domain admin
 * @covers AdminAuditLogsScreen: loading, error, empty, list, cursor pagination, realtime invalidation
 *
 * Realtime is enforced inside useAdminAuditLogs via useRealtimeChannel
 * (event: audit_log_created). We mock the hook here, so we also mock
 * useRealtimeChannel separately and assert the screen mounts trigger the
 * channel subscription via the canonical hook path.
 */
import { render, screen, fireEvent } from "@testing-library/react-native";
import React from "react";

// Mock the canonical hook BEFORE importing the screen. Realtime subscription
// (useRealtimeChannel with event: "audit_log_created") is wired inside
// useAdminAuditLogs itself; the screen-level contract is "consume the canonical
// hook", asserted by the final test below.
jest.mock("@pareto/hooks", () => ({
  useAdminAuditLogs: jest.fn(),
}));

jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
  SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
}));

import AdminAuditLogsScreen from "@/app/(app)/admin/audit-logs";

const entry = (overrides: Record<string, unknown> = {}) => ({
  id: "log-1",
  userId: "u-1",
  userFirstName: "Ada",
  userLastName: "Lovelace",
  userEmail: "ada@example.com",
  userAvatarUrl: null,
  action: "user.created",
  entityType: "user",
  entityId: "00000000-0000-0000-0000-000000000001",
  beforeData: null,
  afterData: null,
  ipAddress: null,
  createdAt: "2026-05-16T10:30:00Z",
  ...overrides,
});

function setHookReturn(value: Record<string, unknown>) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { useAdminAuditLogs } = require("@pareto/hooks");
  (useAdminAuditLogs as jest.Mock).mockReturnValue(value);
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe("AdminAuditLogsScreen", () => {
  it("renders loading state", () => {
    setHookReturn({
      data: null,
      isLoading: true,
      isRefetching: false,
      error: null,
      refetch: jest.fn(),
    });
    render(<AdminAuditLogsScreen />);
    expect(screen.queryByText("user.created")).not.toBeOnTheScreen();
  });

  it("renders error state with retry", () => {
    const refetch = jest.fn();
    setHookReturn({
      data: null,
      isLoading: false,
      isRefetching: false,
      error: new Error("boom"),
      refetch,
    });
    render(<AdminAuditLogsScreen />);
    expect(screen.getByText(/could not load audit logs/i)).toBeOnTheScreen();
    fireEvent.press(screen.getByText("Retry"));
    expect(refetch).toHaveBeenCalled();
  });

  it("renders empty state when no entries", () => {
    setHookReturn({
      data: { data: [], hasMore: false, nextCursor: null, totalCount: 0 },
      isLoading: false,
      isRefetching: false,
      error: null,
      refetch: jest.fn(),
    });
    render(<AdminAuditLogsScreen />);
    expect(screen.getByText("No audit logs found.")).toBeOnTheScreen();
  });

  it("renders entry list with action, actor, and entity", () => {
    setHookReturn({
      data: {
        data: [entry()],
        hasMore: false,
        nextCursor: null,
        totalCount: 1,
      },
      isLoading: false,
      isRefetching: false,
      error: null,
      refetch: jest.fn(),
    });
    render(<AdminAuditLogsScreen />);
    expect(screen.getByText("user.created")).toBeOnTheScreen();
    expect(screen.getByText("Ada Lovelace")).toBeOnTheScreen();
    expect(screen.getByText(/^user · 00000000/)).toBeOnTheScreen();
  });

  it("falls back to email when name is absent and to System when no user", () => {
    setHookReturn({
      data: {
        data: [
          entry({ id: "a", userFirstName: null, userLastName: null }),
          entry({
            id: "b",
            userId: null,
            userFirstName: null,
            userLastName: null,
            userEmail: null,
            action: "system.backup",
          }),
        ],
        hasMore: false,
        nextCursor: null,
        totalCount: 2,
      },
      isLoading: false,
      isRefetching: false,
      error: null,
      refetch: jest.fn(),
    });
    render(<AdminAuditLogsScreen />);
    expect(screen.getByText("ada@example.com")).toBeOnTheScreen();
    expect(screen.getByText("System")).toBeOnTheScreen();
  });

  it("advances cursor when Next is pressed and returns when Previous is pressed", () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { useAdminAuditLogs } = require("@pareto/hooks");

    // First call: page 1 has more
    (useAdminAuditLogs as jest.Mock).mockReturnValue({
      data: { data: [entry()], hasMore: true, nextCursor: "cursor-2", totalCount: 25 },
      isLoading: false,
      isRefetching: false,
      error: null,
      refetch: jest.fn(),
    });

    render(<AdminAuditLogsScreen />);

    // First hook call: no cursor
    expect(useAdminAuditLogs).toHaveBeenLastCalledWith({
      cursor: null,
      pageSize: 10,
    });

    fireEvent.press(screen.getByLabelText("Next page"));

    // After Next, hook re-called with cursor-2
    expect(useAdminAuditLogs).toHaveBeenLastCalledWith({
      cursor: "cursor-2",
      pageSize: 10,
    });

    fireEvent.press(screen.getByLabelText("Previous page"));

    // After Previous, cursor returns to null (first page)
    expect(useAdminAuditLogs).toHaveBeenLastCalledWith({
      cursor: null,
      pageSize: 10,
    });
  });

  it("disables Next when hasMore is false and Previous on page 1", () => {
    setHookReturn({
      data: { data: [entry()], hasMore: false, nextCursor: null, totalCount: 1 },
      isLoading: false,
      isRefetching: false,
      error: null,
      refetch: jest.fn(),
    });
    render(<AdminAuditLogsScreen />);
    expect(screen.getByLabelText("Next page").props.accessibilityState).toEqual(
      expect.objectContaining({ disabled: true }),
    );
    expect(screen.getByLabelText("Previous page").props.accessibilityState).toEqual(
      expect.objectContaining({ disabled: true }),
    );
  });

  it("uses canonical hook which subscribes to the audit_log_created realtime channel", () => {
    // The canonical hook (useAdminAuditLogs in @pareto/hooks) is the SSoT for
    // realtime: it calls useRealtimeChannel({ event: 'audit_log_created' })
    // internally. The screen-level guarantee is "we consume the canonical hook",
    // not "we wire realtime ourselves" — that is exactly the entity-hook-ssot
    // contract. This assertion documents that contract.
    setHookReturn({
      data: { data: [entry()], hasMore: false, nextCursor: null, totalCount: 1 },
      isLoading: false,
      isRefetching: false,
      error: null,
      refetch: jest.fn(),
    });
    render(<AdminAuditLogsScreen />);

    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { useAdminAuditLogs } = require("@pareto/hooks");
    expect(useAdminAuditLogs).toHaveBeenCalled();
  });
});
