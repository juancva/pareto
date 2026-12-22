import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "@repo/db/errors";

const { mockReportError } = vi.hoisted(() => ({ mockReportError: vi.fn() }));
vi.mock("@/lib/observability", () => ({ reportError: mockReportError }));

import { reportFailure, reportHiddenFailure } from "@/lib/errors/report-failure";

beforeEach(() => vi.clearAllMocks());

describe("reportFailure", () => {
  it("reports the original error once, under the reference the user sees", () => {
    const raw = new Error("cannot read properties of undefined");
    const failure = reportFailure("profile-form", raw, { userId: "u1" });

    expect(mockReportError).toHaveBeenCalledExactlyOnceWith(raw, {
      userId: "u1",
      source: "profile-form",
      code: "unexpected",
      reference: failure.reference,
    });
  });

  it("reports a failure of the server under the reference of the server log", () => {
    reportFailure("settings", new AppError("unexpected", { reference: "SERVER01" }));

    expect(mockReportError).toHaveBeenCalledExactlyOnceWith(
      expect.any(AppError),
      expect.objectContaining({ reference: "SERVER01" }),
    );
  });

  it("stays quiet about a wrong password, which the person fixes alone", () => {
    const failure = reportFailure("login", { code: "invalid_credentials", message: "x" });

    expect(failure.code).toBe("invalid_credentials");
    expect(mockReportError).not.toHaveBeenCalled();
  });

  it("names the reason of the provider when the person is not told about it", () => {
    reportHiddenFailure("magic-link", { code: "user_banned", message: "User is banned" });

    expect(mockReportError).toHaveBeenCalledExactlyOnceWith(
      expect.anything(),
      expect.objectContaining({ source: "magic-link", providerCode: "user_banned" }),
    );
  });
});
