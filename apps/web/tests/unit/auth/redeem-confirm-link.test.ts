import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthApiError, AuthRetryableFetchError } from "@supabase/supabase-js";

const { mockVerifyOtp, mockGetClaims, mockSignOut, mockRecordConsent } = vi.hoisted(() => ({
  mockVerifyOtp: vi.fn(),
  mockGetClaims: vi.fn(),
  mockSignOut: vi.fn(),
  mockRecordConsent: vi.fn(),
}));

vi.mock("@repo/db", () => ({
  createClient: () => ({
    auth: { verifyOtp: mockVerifyOtp, getClaims: mockGetClaims, signOut: mockSignOut },
  }),
}));
vi.mock("@/lib/auth/server-actions", () => ({ recordConsent: mockRecordConsent }));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));

import type { ConfirmLink } from "@/lib/auth/confirm-link";
import { redeemConfirmLink } from "@/lib/auth/redeem-confirm-link";
import { reportError } from "@/lib/observability";

const redeem = (
  type: ConfirmLink["type"],
  next: string | null = null,
  shownVersions: string | null = null,
) => redeemConfirmLink({ tokenHash: "hash", type, next }, shownVersions);

const reportedSources = () =>
  vi.mocked(reportError).mock.calls.map(([, details]) => details?.source);

describe("redeemConfirmLink", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockVerifyOtp.mockResolvedValue({
      data: { user: { id: "user-1" }, session: { access_token: "jwt" } },
      error: null,
    });
    mockGetClaims.mockResolvedValue({ data: { claims: { app_role: "standard" } } });
    mockSignOut.mockResolvedValue({ error: null });
    mockRecordConsent.mockResolvedValue({ data: null, error: null });
  });

  it.each([
    ["recovery", null, "/update-password?recovery=user-1"],
    ["recovery", "/update-password?a=1", "/update-password?a=1&recovery=user-1"],
    ["invite", "/portal", "/portal"],
    ["magiclink", "/portal/account", "/portal/account"],
  ] as const)("takes a %s link for %s to %s", async (type, next, destination) => {
    expect(await redeem(type, next)).toEqual({ destination });
    expect(mockVerifyOtp).toHaveBeenCalledExactlyOnceWith({ type, token_hash: "hash" });
  });

  it("takes an admin to the dashboard", async () => {
    mockGetClaims.mockResolvedValue({ data: { claims: { app_role: "admin" } } });
    expect(await redeem("magiclink")).toEqual({ destination: "/admin/dashboard" });
    expect(await redeem("magiclink", "/portal")).toEqual({ destination: "/portal" });
  });

  it("reports a role that could not be read, and goes to the portal", async () => {
    mockGetClaims.mockRejectedValue(new Error("down"));
    expect(await redeem("magiclink")).toEqual({ destination: "/portal" });
    expect(reportedSources()).toEqual(["confirm-link.destination"]);
  });

  it("explains a link that is spent or expired without a report, and changes nothing", async () => {
    mockVerifyOtp.mockResolvedValue({
      data: { session: null },
      error: new AuthApiError("raw", 403, "otp_expired"),
    });
    expect(await redeem("invite", "/portal", "3,2")).toEqual({
      destination: "/error?reason=otp-failed",
    });
    expect(mockRecordConsent).not.toHaveBeenCalled();
    expect(reportedSources()).toEqual([]);
  });

  it.each([
    ["cannot be checked offline", new AuthRetryableFetchError("raw", 0), "unavailable"],
    ["cannot be checked during an outage", new AuthRetryableFetchError("raw", 503), "unavailable"],
    ["is one of too many", new AuthApiError("raw", 429, "over_request_rate_limit"), "rate-limited"],
  ])("explains and reports a link that %s, and changes nothing", async (_case, error, reason) => {
    mockVerifyOtp.mockResolvedValue({ data: { session: null }, error });
    expect(await redeem("invite", "/portal", "3,2")).toEqual({
      destination: `/error?reason=${reason}`,
    });
    expect(mockRecordConsent).not.toHaveBeenCalled();
    expect(reportedSources()).toEqual(["confirm-link"]);
  });

  it("records the terms that an invited person was shown", async () => {
    await redeem("invite", "/portal", "3,2");
    expect(mockRecordConsent).toHaveBeenCalledExactlyOnceWith("3,2");
  });

  it("lets an invited person in when the consent is lost, and reports it", async () => {
    mockRecordConsent.mockRejectedValue(new TypeError("Failed to fetch"));
    expect(await redeem("invite", "/portal", "3,2")).toEqual({ destination: "/portal" });
    expect(reportedSources()).toEqual(["sign-up.consent"]);
  });

  it.each(["recovery", "magiclink", "email_change"] as const)(
    "records no consent for a %s link",
    async (type) => {
      await redeem(type);
      expect(mockRecordConsent).not.toHaveBeenCalled();
    },
  );

  it("closes the other sessions once an email change is complete", async () => {
    expect(await redeem("email_change")).toEqual({ destination: "/portal" });
    expect(mockSignOut).toHaveBeenCalledExactlyOnceWith({ scope: "others" });
  });

  it("waits for the other address after the first link of a secure change", async () => {
    mockVerifyOtp.mockResolvedValue({ data: { user: null, session: null }, error: null });
    expect(await redeem("email_change")).toEqual({ otherAddressPending: true });
    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it.each([
    ["is refused", new AuthApiError("raw", 429, "over_request_rate_limit")],
    ["never arrives", new AuthRetryableFetchError("raw", 0)],
  ])("reports and lets the person in when closing the sessions %s", async (_case, error) => {
    mockSignOut.mockResolvedValue({ error });
    expect(await redeem("email_change")).toEqual({ destination: "/portal" });
    expect(reportedSources()).toEqual(["confirm-link.other-sessions"]);
  });

  it("leaves other sessions open for a sign-in link", async () => {
    await redeem("magiclink");
    expect(mockSignOut).not.toHaveBeenCalled();
  });
});
