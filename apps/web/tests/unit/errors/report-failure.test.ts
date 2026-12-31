// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockReportError } = vi.hoisted(() => ({ mockReportError: vi.fn() }));
vi.mock("@/lib/observability", () => ({ reportError: mockReportError }));

import { actionFail, unwrapAction } from "@/lib/actions/types";
import { reportFailure, reportHiddenFailure } from "@/lib/errors/report-failure";

function thrownBy(run: () => unknown): unknown {
  try {
    run();
  } catch (error) {
    return error;
  }
  throw new Error("It did not throw");
}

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

  it("does not report an edit that lost against a newer version", () => {
    expect(reportFailure("profile-form", { code: "40001" }).code).toBe("conflict");
    expect(mockReportError).not.toHaveBeenCalled();
  });

  it.each([
    ["a page", () => Object.assign(new Error("redacted"), { digest: "SERVER01" })],
    ["an action", () => thrownBy(() => unwrapAction(actionFail("unexpected", "SERVER01")))],
  ])("does not repeat the alert that the server sent for %s", (_where, failOnTheServer) => {
    expect(reportFailure("settings", failOnTheServer()).reference).toBe("SERVER01");
    expect(mockReportError).not.toHaveBeenCalled();
  });

  it.each([
    ["a page", () => Object.assign(new Error("redacted"), { digest: "unavailable" })],
    ["an action", () => thrownBy(() => unwrapAction(actionFail("unavailable")))],
  ])("does not repeat the alert of an outage that the server sent for %s", (_where, fail) => {
    expect(reportFailure("settings", fail()).code).toBe("unavailable");
    expect(mockReportError).not.toHaveBeenCalled();
  });

  it.each([
    ["a page", () => Object.assign(new Error("redacted"), { digest: "forbidden" })],
    ["an action", () => thrownBy(() => unwrapAction(actionFail("forbidden")))],
  ])("reports a failure of %s that the server only logged", (_where, failOnTheServer) => {
    reportFailure("settings", failOnTheServer());
    expect(mockReportError).toHaveBeenCalledExactlyOnceWith(
      expect.any(Error),
      expect.objectContaining({ code: "forbidden" }),
    );
  });

  it("stays quiet about a closed sign-up, which the owner chose", () => {
    expect(reportFailure("sign-up", { code: "signup_disabled", message: "x" }).code).toBe(
      "sign_up_closed",
    );
    expect(mockReportError).not.toHaveBeenCalled();
  });

  it("stays quiet about a wrong password, which the person fixes alone", () => {
    const failure = reportFailure("login", { code: "invalid_credentials", message: "x" });

    expect(failure.code).toBe("invalid_credentials");
    expect(mockReportError).not.toHaveBeenCalled();
  });

  it.each([
    ["ORG01", "organization_needs_owner"],
    ["INV01", "invitation_closed"],
    ["INV02", "invitation_for_another"],
    ["INV03", "already_member"],
    ["INV04", "too_many_invitations"],
    ["INV05", "too_many_to_address"],
    ["no_confirmed_email", "confirm_email_first"],
    ["otp_expired", "link_expired"],
  ])("stays quiet about %s, which the screen explains", (providerCode, code) => {
    expect(reportFailure("screen", { code: providerCode, message: "x" }).code).toBe(code);
    expect(mockReportError).not.toHaveBeenCalled();
  });

  it.each(["over_request_rate_limit", "over_email_send_rate_limit"])(
    "reports %s, which can be abuse or a limit of the whole project",
    (code) => {
      reportFailure("login", { code, message: "x" });
      expect(mockReportError).toHaveBeenCalledOnce();
    },
  );

  it("reports INV08, which means a loop or a stolen session, and not INV09", () => {
    reportFailure("admin.invite", { code: "INV09", message: "x" });
    expect(mockReportError).not.toHaveBeenCalled();
    reportFailure("admin.invite", { code: "INV08", message: "x" });
    expect(mockReportError).toHaveBeenCalledExactlyOnceWith(
      expect.anything(),
      expect.objectContaining({ code: "too_many_app_invitations" }),
    );
  });

  it("names the reason of the provider when the person is not told about it", () => {
    reportHiddenFailure("magic-link", { code: "user_banned", message: "User is banned" });

    expect(mockReportError).toHaveBeenCalledExactlyOnceWith(
      expect.anything(),
      expect.objectContaining({ source: "magic-link", providerCode: "user_banned" }),
    );
  });
});
