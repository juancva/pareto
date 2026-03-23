/**
 * Unit tests for the OAuth callback route handler (app/auth/callback/route.ts).
 * Mocks Supabase server client and observability at module boundary.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

// --- Hoisted mocks ---

const { mockExchangeCodeForSession } = vi.hoisted(() => ({
  mockExchangeCodeForSession: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn().mockResolvedValue({
    auth: {
      exchangeCodeForSession: mockExchangeCodeForSession,
    },
  }),
}));

vi.mock("@/lib/observability", () => ({
  reportError: vi.fn(),
  trackEvent: vi.fn(),
  identifyUser: vi.fn(),
  resetUser: vi.fn(), // not used by this route but included for module completeness
}));

import { GET } from "@/app/auth/callback/route";

function makeRequest(params: Record<string, string> = {}): NextRequest {
  const url = new URL("http://localhost/auth/callback");
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  return new NextRequest(url.toString());
}

describe("GET /auth/callback", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should redirect to /auth/error when no code param is present", async () => {
    const request = makeRequest();

    const response = await GET(request);

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toContain("/auth/error");
    expect(response.headers.get("location")).toContain("missing_code");
  });

  it("should redirect to /protected when exchange succeeds", async () => {
    mockExchangeCodeForSession.mockResolvedValueOnce({
      data: {
        user: {
          id: "user-abc",
          email: "sofia.ramirez@example.com",
          app_metadata: { provider: "google" },
        },
        session: {},
      },
      error: null,
    });

    const request = makeRequest({ code: "valid-auth-code" });

    const response = await GET(request);

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost/protected");
  });

  it("should call exchangeCodeForSession with the provided code", async () => {
    mockExchangeCodeForSession.mockResolvedValueOnce({
      data: {
        user: {
          id: "user-abc",
          email: "sofia.ramirez@example.com",
          app_metadata: {},
        },
        session: {},
      },
      error: null,
    });

    const request = makeRequest({ code: "my-oauth-code" });
    await GET(request);

    expect(mockExchangeCodeForSession).toHaveBeenCalledWith("my-oauth-code");
  });

  it("should redirect to /auth/error when exchangeCodeForSession returns an error", async () => {
    mockExchangeCodeForSession.mockResolvedValueOnce({
      data: { user: null, session: null },
      error: { message: "invalid grant" },
    });

    const request = makeRequest({ code: "expired-code" });

    const response = await GET(request);

    expect(response.status).toBe(307);
    const location = response.headers.get("location") ?? "";
    expect(location).toContain("/auth/error");
    expect(location).toContain("auth_failed");
  });

  it("should redirect to a custom 'next' path when provided and exchange succeeds", async () => {
    mockExchangeCodeForSession.mockResolvedValueOnce({
      data: {
        user: {
          id: "user-abc",
          email: "sofia.ramirez@example.com",
          app_metadata: {},
        },
        session: {},
      },
      error: null,
    });

    const request = makeRequest({ code: "valid-code", next: "/dashboard" });

    const response = await GET(request);

    expect(response.headers.get("location")).toBe("http://localhost/dashboard");
  });
});
