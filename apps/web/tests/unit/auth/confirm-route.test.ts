/**
 * Unit tests for the OTP confirmation route handler (GET /confirm).
 * P0 — this route completes email verification and password-reset flows.
 *
 * next/navigation redirect() throws NEXT_REDIRECT internally.
 * The mock must also throw so route handler execution stops at the redirect call,
 * matching real Next.js behaviour. Pattern: assert redirect URL, not that it throws.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { redirect } from "next/navigation";
import { type NextRequest } from "next/server";

const { mockVerifyOtp, mockGetClaims, mockRpc, mockLogError, mockCompleteSignup } = vi.hoisted(
  () => ({
    mockVerifyOtp: vi.fn(),
    mockGetClaims: vi.fn(),
    mockRpc: vi.fn(),
    mockLogError: vi.fn(),
    mockCompleteSignup: vi.fn(),
  }),
);

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn().mockResolvedValue({
    auth: { verifyOtp: mockVerifyOtp, getClaims: mockGetClaims },
    rpc: mockRpc,
  }),
}));

vi.mock("@/lib/logging", () => ({
  logError: mockLogError,
}));

// validateRedirectUrl is pure — use the real implementation
// (no mock, tests the integration between confirm route and redirect validator)

vi.mock("@/lib/auth/complete-signup", () => ({
  completeSignup: mockCompleteSignup,
}));

import { GET } from "@/app/(auth)/confirm/route";

const mockRedirect = vi.mocked(redirect);

function makeRedirectThrow() {
  mockRedirect.mockImplementation((url) => {
    const error = new Error(String(url)) as Error & { digest?: string };
    error.digest = "NEXT_REDIRECT";
    throw error;
  });
}

function makeRequest(params: Record<string, string>): NextRequest {
  const url = new URL("http://localhost:3000/confirm");
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, v);
  }
  return { url: url.toString() } as unknown as NextRequest;
}

describe("GET /confirm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    makeRedirectThrow();
    // Default: standard-role claim so resolveDestination (ADR-0129) returns the
    // default route with no DB round-trip. Recovery is exempt from role routing.
    mockGetClaims.mockResolvedValue({ data: { claims: { app_role: "standard" } } });
  });

  describe("successful OTP verification", () => {
    it("redirects to the next param (validated) on successful verifyOtp", async () => {
      mockVerifyOtp.mockResolvedValue({ data: { session: null }, error: null });

      try {
        await GET(
          makeRequest({
            token_hash: "abc123hash",
            type: "signup",
            next: "/portal/dashboard",
          }),
        );
      } catch {
        // NEXT_REDIRECT
      }

      expect(mockRedirect).toHaveBeenCalledWith("/portal/dashboard");
    });

    it("routes an admin claim to the admin dashboard for a non-recovery OTP (ADR-0129)", async () => {
      mockVerifyOtp.mockResolvedValue({ data: { session: null }, error: null });
      mockGetClaims.mockResolvedValue({ data: { claims: { app_role: "admin" } } });

      try {
        await GET(makeRequest({ token_hash: "abc123hash", type: "signup" }));
      } catch {
        // NEXT_REDIRECT
      }

      expect(mockRedirect).toHaveBeenCalledWith("/admin/dashboard");
    });

    it("does not role-route a recovery OTP even for an admin claim", async () => {
      mockVerifyOtp.mockResolvedValue({ data: { session: null }, error: null });
      mockGetClaims.mockResolvedValue({ data: { claims: { app_role: "admin" } } });

      try {
        await GET(makeRequest({ token_hash: "abc123hash", type: "recovery" }));
      } catch {
        // NEXT_REDIRECT
      }

      expect(mockRedirect).toHaveBeenCalledWith("/update-password?recovery=1");
    });

    it("redirects to /update-password when next param is absent and type is recovery", async () => {
      mockVerifyOtp.mockResolvedValue({ data: { session: null }, error: null });

      try {
        await GET(makeRequest({ token_hash: "abc123hash", type: "recovery" }));
      } catch {
        // NEXT_REDIRECT
      }

      expect(mockRedirect).toHaveBeenCalledWith("/update-password?recovery=1");
    });

    it("falls back to /update-password when next is an external URL and type is recovery", async () => {
      mockVerifyOtp.mockResolvedValue({ data: { session: null }, error: null });

      try {
        await GET(
          makeRequest({
            token_hash: "abc123hash",
            type: "recovery",
            next: "https://evil.com",
          }),
        );
      } catch {
        // NEXT_REDIRECT
      }

      // Open-redirect blocked; falls back to defaultNext for recovery = /update-password
      expect(mockRedirect).toHaveBeenCalledWith("/update-password?recovery=1");
    });

    it("handles all valid OTP types without error", async () => {
      // recovery → /update-password; all others → DEFAULT_AUTHENTICATED_ROUTE (/portal/dashboard)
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
          await GET(makeRequest({ token_hash: "hash", type }));
        } catch {
          // NEXT_REDIRECT
        }

        expect(mockRedirect).toHaveBeenCalledWith(expectedRedirect);
        expect(mockRedirect).not.toHaveBeenCalledWith("/error?reason=invalid-params");
      }
    });
  });

  describe("signup completion", () => {
    it.each(["signup", "email"])(
      "completes the signup for type %s, before redirecting",
      async (type) => {
        const session = { access_token: "jwt" };
        mockVerifyOtp.mockResolvedValue({ data: { session }, error: null });
        const request = makeRequest({ token_hash: "hash", type, consent: "1", welcome: "1" });

        await GET(request).catch(() => {});

        expect(mockCompleteSignup).toHaveBeenCalledExactlyOnceWith(
          expect.objectContaining({ request, session, source: "auth/confirm" }),
        );
        expect(mockCompleteSignup.mock.invocationCallOrder[0]).toBeLessThan(
          mockRedirect.mock.invocationCallOrder[0],
        );
      },
    );

    it.each(["recovery", "invite", "magiclink", "email_change"])(
      "ignores the signup flags for type %s",
      async (type) => {
        mockVerifyOtp.mockResolvedValue({ data: { session: null }, error: null });
        await GET(makeRequest({ token_hash: "hash", type, consent: "1", welcome: "1" })).catch(
          () => {},
        );
        expect(mockCompleteSignup).not.toHaveBeenCalled();
      },
    );

    it("does not complete the signup when verification fails", async () => {
      mockVerifyOtp.mockResolvedValue({
        data: { session: null },
        error: { message: "Token has expired" },
      });
      await GET(
        makeRequest({ token_hash: "hash", type: "signup", consent: "1", welcome: "1" }),
      ).catch(() => {});
      expect(mockCompleteSignup).not.toHaveBeenCalled();
    });
  });

  describe("failed OTP verification", () => {
    it("redirects to /error?reason=otp-failed when verifyOtp returns an error", async () => {
      mockVerifyOtp.mockResolvedValue({ error: { message: "Token has expired" } });

      try {
        await GET(makeRequest({ token_hash: "expiredhash", type: "recovery" }));
      } catch {
        // NEXT_REDIRECT
      }

      expect(mockRedirect).toHaveBeenCalledWith("/error?reason=otp-failed");
    });

    it("logs the verifyOtp error before redirecting", async () => {
      mockVerifyOtp.mockResolvedValue({ error: { message: "Invalid token" } });

      try {
        await GET(makeRequest({ token_hash: "badhash", type: "signup" }));
      } catch {
        // NEXT_REDIRECT
      }

      expect(mockLogError).toHaveBeenCalledWith("auth/confirm", "Invalid token", expect.anything());
    });
  });

  describe("missing / invalid params", () => {
    it("redirects to /error?reason=invalid-params when token_hash is missing", async () => {
      try {
        await GET(makeRequest({ type: "signup" }));
      } catch {
        // NEXT_REDIRECT
      }

      expect(mockRedirect).toHaveBeenCalledWith("/error?reason=invalid-params");
    });

    it("redirects to /error?reason=invalid-params when type is missing", async () => {
      try {
        await GET(makeRequest({ token_hash: "abc123hash" }));
      } catch {
        // NEXT_REDIRECT
      }

      expect(mockRedirect).toHaveBeenCalledWith("/error?reason=invalid-params");
    });

    it("redirects to /error?reason=invalid-params when type is an unknown value", async () => {
      try {
        await GET(makeRequest({ token_hash: "abc123hash", type: "unknown_type" }));
      } catch {
        // NEXT_REDIRECT
      }

      expect(mockRedirect).toHaveBeenCalledWith("/error?reason=invalid-params");
    });

    it("does not call verifyOtp when params are missing", async () => {
      try {
        await GET(makeRequest({}));
      } catch {
        // NEXT_REDIRECT
      }

      expect(mockVerifyOtp).not.toHaveBeenCalled();
    });
  });
});
