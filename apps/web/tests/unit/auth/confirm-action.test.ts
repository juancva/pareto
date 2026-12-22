import { describe, it, expect, vi, beforeEach } from "vitest";
import { redirect } from "next/navigation";

const { mockVerifyOtp, mockGetClaims, mockRpc, mockLogError, mockCompleteSignup, mockSignOut } =
  vi.hoisted(() => ({
    mockVerifyOtp: vi.fn(),
    mockGetClaims: vi.fn(),
    mockRpc: vi.fn(),
    mockLogError: vi.fn(),
    mockCompleteSignup: vi.fn(),
    mockSignOut: vi.fn(),
  }));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn().mockResolvedValue({
    auth: { verifyOtp: mockVerifyOtp, getClaims: mockGetClaims, signOut: mockSignOut },
    rpc: mockRpc,
  }),
}));

const requestHeaders = new Headers({ "user-agent": "vitest" });
vi.mock("next/headers", () => ({ headers: () => Promise.resolve(requestHeaders) }));

vi.mock("@/lib/logging", () => ({
  logError: mockLogError,
}));

vi.mock("@/lib/auth/complete-signup", () => ({
  completeSignup: mockCompleteSignup,
}));

import { confirmEmailLinkAction } from "@/lib/auth/confirm-action";

const mockRedirect = vi.mocked(redirect);

function makeRedirectThrow() {
  mockRedirect.mockImplementation((url) => {
    const error = new Error(String(url)) as Error & { digest?: string };
    error.digest = "NEXT_REDIRECT";
    throw error;
  });
}

function makeForm(params: Record<string, string>): FormData {
  const form = new FormData();
  for (const [k, v] of Object.entries(params)) form.set(k, v);
  return form;
}

describe("confirmEmailLinkAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    makeRedirectThrow();
    mockGetClaims.mockResolvedValue({ data: { claims: { app_role: "standard" } } });
  });

  describe("successful OTP verification", () => {
    it("redirects to the next param (validated) on successful verifyOtp", async () => {
      mockVerifyOtp.mockResolvedValue({ data: { session: null }, error: null });

      try {
        await confirmEmailLinkAction(
          makeForm({
            token_hash: "abc123hash",
            type: "signup",
            next: "/portal/dashboard",
          }),
        );
      } catch {}

      expect(mockRedirect).toHaveBeenCalledWith("/portal/dashboard");
    });

    it("routes an admin claim to the admin dashboard for a non-recovery OTP (ADR-0129)", async () => {
      mockVerifyOtp.mockResolvedValue({ data: { session: null }, error: null });
      mockGetClaims.mockResolvedValue({ data: { claims: { app_role: "admin" } } });

      try {
        await confirmEmailLinkAction(makeForm({ token_hash: "abc123hash", type: "signup" }));
      } catch {}

      expect(mockRedirect).toHaveBeenCalledWith("/admin/dashboard");
    });

    it("does not role-route a recovery OTP even for an admin claim", async () => {
      mockVerifyOtp.mockResolvedValue({ data: { session: null }, error: null });
      mockGetClaims.mockResolvedValue({ data: { claims: { app_role: "admin" } } });

      try {
        await confirmEmailLinkAction(makeForm({ token_hash: "abc123hash", type: "recovery" }));
      } catch {}

      expect(mockRedirect).toHaveBeenCalledWith("/update-password?recovery=1");
    });

    it("redirects to /update-password when next param is absent and type is recovery", async () => {
      mockVerifyOtp.mockResolvedValue({ data: { session: null }, error: null });

      try {
        await confirmEmailLinkAction(makeForm({ token_hash: "abc123hash", type: "recovery" }));
      } catch {}

      expect(mockRedirect).toHaveBeenCalledWith("/update-password?recovery=1");
    });

    it("falls back to /update-password when next is an external URL and type is recovery", async () => {
      mockVerifyOtp.mockResolvedValue({ data: { session: null }, error: null });

      try {
        await confirmEmailLinkAction(
          makeForm({
            token_hash: "abc123hash",
            type: "recovery",
            next: "https://evil.com",
          }),
        );
      } catch {}

      expect(mockRedirect).toHaveBeenCalledWith("/update-password?recovery=1");
    });

    it("handles all valid OTP types without error", async () => {
      const cases: [string, string][] = [
        ["signup", "/portal/dashboard"],
        ["recovery", "/update-password?recovery=1"],
        ["invite", "/portal/dashboard"],
        ["magiclink", "/portal/dashboard"],
        ["email_change", "/portal/dashboard"],
        ["email", "/portal/dashboard"],
      ];

      for (const [type, expectedRedirect] of cases) {
        vi.clearAllMocks();
        makeRedirectThrow();
        mockVerifyOtp.mockResolvedValue({ data: { session: null }, error: null });

        try {
          await confirmEmailLinkAction(makeForm({ token_hash: "hash", type }));
        } catch {}

        expect(mockRedirect).toHaveBeenCalledWith(expectedRedirect);
        expect(mockRedirect).not.toHaveBeenCalledWith("/error?reason=invalid-params");
      }
    });
  });

  describe("other sessions after an email change", () => {
    const confirmEmailChange = async () => {
      const session = { access_token: "jwt" };
      mockVerifyOtp.mockResolvedValue({ data: { session }, error: null });
      await confirmEmailLinkAction(makeForm({ token_hash: "hash", type: "email_change" })).catch(
        () => {},
      );
    };

    it("closes them once the change is confirmed", async () => {
      mockSignOut.mockResolvedValue({ error: null });
      await confirmEmailChange();
      expect(mockSignOut).toHaveBeenCalledExactlyOnceWith({ scope: "others" });
      expect(mockRedirect).toHaveBeenCalledWith("/portal/dashboard");
    });

    it("alerts when they stay open, and still lets the person in", async () => {
      mockSignOut.mockResolvedValue({ error: { message: "service down" } });
      await confirmEmailChange();
      expect(mockLogError).toHaveBeenCalledExactlyOnceWith(
        "auth/confirm",
        expect.stringContaining("service down"),
        {},
        { alert: true },
      );
      expect(mockRedirect).toHaveBeenCalledWith("/portal/dashboard");
    });

    it("leaves other sessions open for a sign-in link", async () => {
      mockVerifyOtp.mockResolvedValue({ data: { session: null }, error: null });
      await confirmEmailLinkAction(makeForm({ token_hash: "hash", type: "magiclink" })).catch(
        () => {},
      );
      expect(mockSignOut).not.toHaveBeenCalled();
    });
  });

  describe("signup completion", () => {
    it.each(["signup", "email"])(
      "completes the signup for type %s, before redirecting",
      async (type) => {
        const session = { access_token: "jwt" };
        mockVerifyOtp.mockResolvedValue({ data: { session }, error: null });
        const form = makeForm({ token_hash: "hash", type, consent: "1", welcome: "1" });

        await confirmEmailLinkAction(form).catch(() => {});

        expect(mockCompleteSignup).toHaveBeenCalledExactlyOnceWith(
          expect.objectContaining({ requestHeaders, session, source: "auth/confirm" }),
        );
        const { flags } = mockCompleteSignup.mock.calls[0][0] as { flags: URLSearchParams };
        expect(flags.get("consent")).toBe("1");
        expect(flags.get("welcome")).toBe("1");
        expect(mockCompleteSignup.mock.invocationCallOrder[0]).toBeLessThan(
          mockRedirect.mock.invocationCallOrder[0],
        );
      },
    );

    it.each(["recovery", "invite", "magiclink", "email_change"])(
      "ignores the signup flags for type %s",
      async (type) => {
        mockVerifyOtp.mockResolvedValue({ data: { session: null }, error: null });
        await confirmEmailLinkAction(
          makeForm({ token_hash: "hash", type, consent: "1", welcome: "1" }),
        ).catch(() => {});
        expect(mockCompleteSignup).not.toHaveBeenCalled();
      },
    );

    it("does not complete the signup when verification fails", async () => {
      mockVerifyOtp.mockResolvedValue({
        data: { session: null },
        error: { message: "Token has expired" },
      });
      await confirmEmailLinkAction(
        makeForm({ token_hash: "hash", type: "signup", consent: "1", welcome: "1" }),
      ).catch(() => {});
      expect(mockCompleteSignup).not.toHaveBeenCalled();
    });
  });

  describe("failed OTP verification", () => {
    it("redirects to /error?reason=otp-failed when verifyOtp returns an error", async () => {
      mockVerifyOtp.mockResolvedValue({ error: { message: "Token has expired" } });

      try {
        await confirmEmailLinkAction(makeForm({ token_hash: "expiredhash", type: "recovery" }));
      } catch {}

      expect(mockRedirect).toHaveBeenCalledWith("/error?reason=otp-failed");
    });

    it("logs the verifyOtp error before redirecting", async () => {
      mockVerifyOtp.mockResolvedValue({ error: { message: "Invalid token" } });

      try {
        await confirmEmailLinkAction(makeForm({ token_hash: "badhash", type: "signup" }));
      } catch {}

      expect(mockLogError).toHaveBeenCalledWith("auth/confirm", "Invalid token", expect.anything());
    });
  });

  describe("missing / invalid params", () => {
    it("redirects to /error?reason=invalid-params when token_hash is missing", async () => {
      try {
        await confirmEmailLinkAction(makeForm({ type: "signup" }));
      } catch {}

      expect(mockRedirect).toHaveBeenCalledWith("/error?reason=invalid-params");
    });

    it("redirects to /error?reason=invalid-params when type is missing", async () => {
      try {
        await confirmEmailLinkAction(makeForm({ token_hash: "abc123hash" }));
      } catch {}

      expect(mockRedirect).toHaveBeenCalledWith("/error?reason=invalid-params");
    });

    it("redirects to /error?reason=invalid-params when type is an unknown value", async () => {
      try {
        await confirmEmailLinkAction(makeForm({ token_hash: "abc123hash", type: "unknown_type" }));
      } catch {}

      expect(mockRedirect).toHaveBeenCalledWith("/error?reason=invalid-params");
    });

    it("does not call verifyOtp when params are missing", async () => {
      try {
        await confirmEmailLinkAction(makeForm({}));
      } catch {}

      expect(mockVerifyOtp).not.toHaveBeenCalled();
    });
  });
});
