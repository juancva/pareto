// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockLogError } = vi.hoisted(() => ({ mockLogError: vi.fn() }));
vi.mock("@/lib/logging", () => ({ logError: mockLogError }));

import { unwrapAction } from "@/lib/actions/types";
import { failAction } from "@/lib/errors/fail-action";
import { errorText } from "@repo/db/errors";

const RAW = "duplicate key value violates constraint users_email_key";

beforeEach(() => vi.clearAllMocks());

describe("failAction", () => {
  it("answers with a code and logs the detail under the reference the user sees", () => {
    const result = failAction("orders.create", new Error(RAW));

    expect(JSON.stringify(result)).not.toContain(RAW);
    expect(result.error).toEqual({ code: "unexpected", reference: expect.any(String) });
    expect(mockLogError).toHaveBeenCalledWith(
      "orders.create",
      RAW,
      expect.objectContaining({ reference: result.error.reference }),
      { alert: true },
    );
  });

  it.each([
    ["the user can fix", { code: "23505", message: RAW }],
    ["the server refuses", { code: "42501", message: RAW }],
  ])("logs a failure that %s without an alert", (_why, error) => {
    failAction("orders.create", error);
    expect(mockLogError.mock.calls[0]?.[3]).toEqual({ alert: false });
  });

  it("alerts when a service is down, since the browser may not be allowed to report it", () => {
    failAction("orders.create", { code: "", message: "fetch failed" });
    expect(mockLogError.mock.calls[0]?.[3]).toEqual({ alert: true });
  });

  it("gives no reference for a failure the user can fix", () => {
    expect(failAction("orders.create", { code: "23505", message: RAW }).error).toEqual({
      code: "already_exists",
    });
  });

  it("lets one action read a provider code its own way", () => {
    const error = { code: "user_not_found", message: RAW };
    expect(failAction("admin.x", error, { user_not_found: "not_found" }).error.code).toBe(
      "not_found",
    );
  });

  it("does not blame the user's connection when the server lost its own", () => {
    expect(failAction("x", { code: "", message: "fetch failed" }).error.code).toBe("unavailable");
  });
});

describe("unwrapAction", () => {
  it("returns the data of a success", () => {
    expect(unwrapAction({ data: { id: 1 }, error: null })).toEqual({ id: 1 });
  });

  it("throws the failure with the reference the server logged", () => {
    const failed = failAction("x", new Error(RAW));
    try {
      unwrapAction(failed);
      expect.unreachable();
    } catch (error) {
      expect(errorText(error)).toContain(`Reference: ${failed.error.reference}`);
    }
  });
});
