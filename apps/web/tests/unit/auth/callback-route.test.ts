/**
 * Unit tests for the OAuth PKCE callback route handler (GET /callback).
 * P0 — this route exchanges the OAuth code for a session; failures leave the user unauthenticated.
 *
 * next/navigation redirect() throws NEXT_REDIRECT internally.
 * Mocks must also throw to stop route execution at redirect calls.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { redirect } from "next/navigation";
import { type NextRequest } from "next/server";

const { mockExchangeCodeForSession, mockGetClaims, mockRpc, mockLogError, mockCompleteSignup } =
  vi.hoisted(() => ({
    mockExchangeCodeForSession: vi.fn(),
    mockGetClaims: vi.fn(),
    mockRpc: vi.fn(),
    mockLogError: vi.fn(),
    mockCompleteSignup: vi.fn(),
  }));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn().mockResolvedValue({
    auth: { exchangeCodeForSession: mockExchangeCodeForSession, getClaims: mockGetClaims },
    rpc: mockRpc,
  }),
}));

vi.mock("@/lib/logging", () => ({
  logError: mockLogError,
}));

// The callback route transitively imports lib/env (via observability), whose createEnv
// throws at module load when NEXT_PUBLIC_* are absent in the test runner. Mock it so the
// suite loads. Mirrors tests/unit/admin/admin-user-actions.test.ts.
vi.mock("@/lib/env", () => ({
  env: {
    NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "test-anon-key",
    NEXT_PUBLIC_SITE_URL: "https://example.test",
    NEXT_PUBLIC_OBSERVABILITY_ENABLED: false,
  },
}));

vi.mock("@/lib/auth/complete-signup", () => ({
  completeSignup: mockCompleteSignup,
}));

import { GET } from "@/app/(auth)/callback/route";

const mockRedirect = vi.mocked(redirect);

function makeRedirectThrow() {
  mockRedirect.mockImplementation((url) => {
    const error = new Error(String(url)) as Error & { digest?: string };
    error.digest = "NEXT_REDIRECT";
    throw error;
  });
}

function makeRequest(params: Record<string, string>): NextRequest {
  const url = new URL("http://localhost:3000/callback");
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, v);
  }
  return { url: url.toString() } as unknown as NextRequest;
}

describe("GET /callback", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    makeRedirectThrow();
    // Default: a standard-role claim so resolveDestination (ADR-0129) returns the
    // default route without a DB round-trip. Admin-routing test overrides this.
    mockGetClaims.mockResolvedValue({ data: { claims: { app_role: "standard" } } });
  });

  describe("successful code exchange", () => {
    it("redirects to DEFAULT_AUTHENTICATED_ROUTE on successful exchange", async () => {
      mockExchangeCodeForSession.mockResolvedValue({ data: { session: null }, error: null });

      try {
        await GET(makeRequest({ code: "valid-oauth-code" }));
      } catch {
        // NEXT_REDIRECT
      }

      expect(mockRedirect).toHaveBeenCalledWith("/portal/dashboard");
    });

    it("redirects to validated next param when provided", async () => {
      mockExchangeCodeForSession.mockResolvedValue({ data: { session: null }, error: null });

      try {
        await GET(makeRequest({ code: "valid-oauth-code", next: "/account" }));
      } catch {
        // NEXT_REDIRECT
      }

      expect(mockRedirect).toHaveBeenCalledWith("/account");
    });

    it("falls back to DEFAULT_AUTHENTICATED_ROUTE when next param is an external URL", async () => {
      mockExchangeCodeForSession.mockResolvedValue({ data: { session: null }, error: null });

      try {
        await GET(makeRequest({ code: "valid-oauth-code", next: "https://evil.com" }));
      } catch {
        // NEXT_REDIRECT
      }

      expect(mockRedirect).toHaveBeenCalledWith("/portal/dashboard");
    });

    it("routes an admin claim to the admin dashboard (ADR-0129)", async () => {
      mockExchangeCodeForSession.mockResolvedValue({ data: { session: null }, error: null });
      mockGetClaims.mockResolvedValue({ data: { claims: { app_role: "admin" } } });

      try {
        await GET(makeRequest({ code: "valid-oauth-code" }));
      } catch {
        // NEXT_REDIRECT
      }

      expect(mockRedirect).toHaveBeenCalledWith("/admin/dashboard");
    });

    it("respects an explicit non-default next even for an admin claim", async () => {
      mockExchangeCodeForSession.mockResolvedValue({ data: { session: null }, error: null });
      mockGetClaims.mockResolvedValue({ data: { claims: { app_role: "admin" } } });

      try {
        await GET(makeRequest({ code: "valid-oauth-code", next: "/account" }));
      } catch {
        // NEXT_REDIRECT
      }

      expect(mockRedirect).toHaveBeenCalledWith("/account");
    });

    it("passes the code to exchangeCodeForSession", async () => {
      mockExchangeCodeForSession.mockResolvedValue({ data: { session: null }, error: null });

      try {
        await GET(makeRequest({ code: "pkce-code-xyz" }));
      } catch {
        // NEXT_REDIRECT
      }

      expect(mockExchangeCodeForSession).toHaveBeenCalledWith("pkce-code-xyz");
    });
  });

  describe("signup completion", () => {
    it("completes the signup with the exchanged session, before redirecting", async () => {
      const session = { access_token: "jwt" };
      mockExchangeCodeForSession.mockResolvedValue({ data: { session }, error: null });
      const request = makeRequest({ code: "valid-oauth-code", consent: "1", welcome: "1" });

      await GET(request).catch(() => {});

      expect(mockCompleteSignup).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ request, session, source: "auth/callback" }),
      );
      expect(mockCompleteSignup.mock.invocationCallOrder[0]).toBeLessThan(
        mockRedirect.mock.invocationCallOrder[0],
      );
    });

    it("does not complete the signup when the exchange fails", async () => {
      mockExchangeCodeForSession.mockResolvedValue({
        data: { session: null },
        error: { message: "bad", code: "bad" },
      });
      await GET(makeRequest({ code: "x", consent: "1", welcome: "1" })).catch(() => {});
      expect(mockCompleteSignup).not.toHaveBeenCalled();
    });
  });

  describe("failed code exchange", () => {
    it("redirects to /error?reason=oauth-failed when exchange returns an error", async () => {
      mockExchangeCodeForSession.mockResolvedValue({
        error: { message: "Code already used", code: "bad_oauth_code" },
      });

      try {
        await GET(makeRequest({ code: "used-code" }));
      } catch {
        // NEXT_REDIRECT
      }

      expect(mockRedirect).toHaveBeenCalledWith("/error?reason=oauth-failed");
    });

    it("logs the exchange error before redirecting", async () => {
      mockExchangeCodeForSession.mockResolvedValue({
        error: { message: "OAuth provider error", code: "provider_error" },
      });

      try {
        await GET(makeRequest({ code: "bad-code" }));
      } catch {
        // NEXT_REDIRECT
      }

      expect(mockLogError).toHaveBeenCalledWith(
        "auth/callback",
        "OAuth provider error",
        expect.anything(),
      );
    });
  });

  describe("missing code param", () => {
    it("redirects to /error?reason=invalid-params when code is missing", async () => {
      try {
        await GET(makeRequest({}));
      } catch {
        // NEXT_REDIRECT
      }

      expect(mockRedirect).toHaveBeenCalledWith("/error?reason=invalid-params");
    });

    it("does not call exchangeCodeForSession when code is missing", async () => {
      try {
        await GET(makeRequest({}));
      } catch {
        // NEXT_REDIRECT
      }

      expect(mockExchangeCodeForSession).not.toHaveBeenCalled();
    });

    it("logs the missing code error", async () => {
      try {
        await GET(makeRequest({}));
      } catch {
        // NEXT_REDIRECT
      }

      expect(mockLogError).toHaveBeenCalledWith(
        "auth/callback",
        "Missing OAuth code",
        expect.anything(),
      );
    });
  });
});
