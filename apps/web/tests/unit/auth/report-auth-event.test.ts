import { beforeEach, expect, it, vi } from "vitest";

const { mockLogAuthEvent, mockReportError } = vi.hoisted(() => ({
  mockLogAuthEvent: vi.fn(),
  mockReportError: vi.fn(),
}));
vi.mock("@/lib/auth/server-actions", () => ({ logAuthEvent: mockLogAuthEvent }));
vi.mock("@/lib/observability", () => ({ reportError: mockReportError }));

import { reportAuthEvent } from "@/lib/auth/report-auth-event";

beforeEach(() => vi.clearAllMocks());

it("sends the event to the server", async () => {
  mockLogAuthEvent.mockResolvedValue(undefined);
  await reportAuthEvent("password_update_failed");
  expect(mockLogAuthEvent).toHaveBeenCalledExactlyOnceWith("password_update_failed");
  expect(mockReportError).not.toHaveBeenCalled();
});

it("reports an event that never reached the server, and does not break the form", async () => {
  const offline = new TypeError("Failed to fetch");
  mockLogAuthEvent.mockRejectedValue(offline);
  await expect(reportAuthEvent("password_update_failed")).resolves.toBeUndefined();
  expect(mockReportError).toHaveBeenCalledExactlyOnceWith(
    offline,
    expect.objectContaining({ source: "auth-event", event: "password_update_failed" }),
  );
});
