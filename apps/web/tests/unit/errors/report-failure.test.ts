import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "@repo/db/errors";

const { mockReportError } = vi.hoisted(() => ({ mockReportError: vi.fn() }));
vi.mock("@/lib/observability", () => ({ reportError: mockReportError }));

import { logBrowserFailure } from "@/lib/errors/log-browser-failure";
import { reportFailure, reportHiddenFailure } from "@/lib/errors/report-failure";

beforeEach(() => vi.clearAllMocks());

describe("reportFailure", () => {
  it("logs the detail of a browser failure under the reference the user sees", () => {
    const raw = new Error("cannot read properties of undefined");
    const failure = reportFailure("profile-form", raw, { userId: "u1" });

    expect(logBrowserFailure).toHaveBeenCalledWith({
      source: "profile-form",
      code: "unexpected",
      message: raw.message,
      providerCode: undefined,
      reference: failure.reference,
    });
    expect(mockReportError).toHaveBeenCalledWith(
      raw,
      expect.objectContaining({ userId: "u1", reference: failure.reference }),
    );
  });

  it("does not log again what the server has already logged", () => {
    reportFailure("settings", new AppError("unexpected", { reference: "SERVER01" }));

    expect(logBrowserFailure).not.toHaveBeenCalled();
    expect(mockReportError).toHaveBeenCalledOnce();
  });

  it("stays quiet about a wrong password, which the person fixes alone", () => {
    const failure = reportFailure("login", { code: "invalid_credentials", message: "x" });

    expect(failure.code).toBe("invalid_credentials");
    expect(logBrowserFailure).not.toHaveBeenCalled();
    expect(mockReportError).not.toHaveBeenCalled();
  });

  it("logs that same failure when the person is not told about it", () => {
    reportHiddenFailure("magic-link", { code: "user_banned", message: "User is banned" });

    expect(logBrowserFailure).toHaveBeenCalledWith(
      expect.objectContaining({ providerCode: "user_banned" }),
    );
  });

  it("does not try to reach the server when the network is what failed", () => {
    reportFailure("query", { code: "", message: "TypeError: Failed to fetch" });
    expect(logBrowserFailure).not.toHaveBeenCalled();
  });

  it("cuts a detail longer than the log accepts", () => {
    reportFailure("query", new Error("x".repeat(2000)));
    expect(vi.mocked(logBrowserFailure).mock.calls[0][0].message).toHaveLength(500);
  });

  it("still answers when the log is down", async () => {
    vi.mocked(logBrowserFailure).mockRejectedValueOnce(new Error("offline"));
    expect(reportFailure("query", new Error("x")).code).toBe("unexpected");
    await Promise.resolve();
  });
});
