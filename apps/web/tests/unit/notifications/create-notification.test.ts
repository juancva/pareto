/**
 * Unit tests for lib/notifications/index.ts — createNotification()
 * P1 — fire-and-forget server action must never throw; errors must be logged silently.
 *
 * createNotification: calls create_notification RPC via service client,
 * logs errors silently, never throws.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockRpc, mockLogError, mockLogAnalytics } = vi.hoisted(() => ({
  mockRpc: vi.fn(),
  mockLogError: vi.fn().mockResolvedValue(undefined),
  mockLogAnalytics: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: vi.fn(() => ({
    rpc: mockRpc,
  })),
}));

vi.mock("@/lib/logging", () => ({
  logError: mockLogError,
  logAnalytics: mockLogAnalytics,
}));

// server-only guard must be mocked in test environment
vi.mock("server-only", () => ({}));

import { createNotification } from "@/lib/notifications";

// ─── createNotification ───────────────────────────────────────────────────────

describe("createNotification", () => {
  beforeEach(() => vi.clearAllMocks());

  it("calls create_notification RPC with correct params", async () => {
    mockRpc.mockResolvedValue({ error: null });

    await createNotification({
      userId: "user-abc",
      title: "Welcome to Pareto",
      body: "Your account is ready.",
      type: "success",
      metadata: { source: "onboarding" },
      createdBy: "system",
    });

    expect(mockRpc).toHaveBeenCalledWith(
      "create_notification",
      expect.objectContaining({
        p_user_id: "user-abc",
        p_title: "Welcome to Pareto",
        p_body: "Your account is ready.",
        p_type: "success",
        p_metadata: { source: "onboarding" },
        p_created_by: "system",
      }),
    );
  });

  it("defaults type to 'info' and metadata to {} when not provided", async () => {
    mockRpc.mockResolvedValue({ error: null });

    await createNotification({ userId: "user-xyz", title: "Update available" });

    expect(mockRpc).toHaveBeenCalledWith(
      "create_notification",
      expect.objectContaining({
        p_type: "info",
        p_metadata: {},
        p_body: null,
        p_created_by: null,
      }),
    );
  });

  it("never throws when RPC returns an error — logs the error instead", async () => {
    mockRpc.mockResolvedValue({ error: { code: "42501", message: "permission denied" } });

    await expect(
      createNotification({ userId: "user-def", title: "Blocked notification" }),
    ).resolves.toBeUndefined();

    expect(mockLogError).toHaveBeenCalledWith(
      "notifications.create",
      "permission denied",
      expect.objectContaining({ userId: "user-def", title: "Blocked notification" }),
    );
  });

  it("never throws when the RPC throws an exception", async () => {
    mockRpc.mockRejectedValue(new Error("Network timeout"));

    await expect(
      createNotification({ userId: "user-ghi", title: "Silent fail" }),
    ).resolves.toBeUndefined();

    expect(mockLogError).toHaveBeenCalledWith(
      "notifications.create",
      "Network timeout",
      expect.objectContaining({ userId: "user-ghi" }),
    );
  });

  it("never throws for non-Error exceptions (e.g. a thrown string)", async () => {
    mockRpc.mockRejectedValue("raw string error");

    await expect(
      createNotification({ userId: "user-jkl", title: "Another silent fail" }),
    ).resolves.toBeUndefined();

    expect(mockLogError).toHaveBeenCalledWith(
      "notifications.create",
      "Unknown error creating notification",
      expect.any(Object),
    );
  });

  it("returns void (undefined) on success", async () => {
    mockRpc.mockResolvedValue({ error: null });

    const result = await createNotification({ userId: "user-mno", title: "Hello" });

    expect(result).toBeUndefined();
  });

  // Lifecycle analytics (notification.created). Read-side events live in the
  // mark-read RPCs (see migration notification_analytics_events).
  it("emits notification.created analytics on success", async () => {
    mockRpc.mockResolvedValue({ error: null });

    await createNotification({ userId: "user-abc", title: "Welcome", type: "success" });

    expect(mockLogAnalytics).toHaveBeenCalledWith({
      eventName: "notification.created",
      userId: "user-abc",
      properties: { type: "success" },
    });
  });

  it("does NOT emit notification.created when the RPC returns an error", async () => {
    mockRpc.mockResolvedValue({ error: { code: "42501", message: "permission denied" } });

    await createNotification({ userId: "user-def", title: "Blocked" });

    expect(mockLogAnalytics).not.toHaveBeenCalled();
  });
});
