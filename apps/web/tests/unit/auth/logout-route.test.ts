/**
 * Unit tests for the POST /api/auth/logout route handler.
 * P0 — this is the server-side sign-out + audit endpoint. The client wrapper
 * `performLogout()` is covered separately in logout.test.ts; this exercises the
 * route's own security gates (origin/referer CSRF guard), audit attribution, and
 * fail-safe behavior (always returns 200 even when signOut errors or throws).
 *
 * The handler resolves the user BEFORE signOut so the audit row attributes to the
 * right user, and uses logAudit (not logAuthEvent) because the session cookie is
 * gone post-signOut.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { type NextRequest } from "next/server";
import { AUDIT_ACTIONS, ENTITY_TYPES } from "@/lib/audit/types";

const { mockGetUser, mockSignOut, mockLogAudit, mockLogError, mockGetClientIp } = vi.hoisted(
  () => ({
    mockGetUser: vi.fn(),
    mockSignOut: vi.fn(),
    mockLogAudit: vi.fn(),
    mockLogError: vi.fn(),
    mockGetClientIp: vi.fn(),
  }),
);

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn().mockResolvedValue({
    auth: { getUser: mockGetUser, signOut: mockSignOut },
  }),
}));

vi.mock("@/lib/logging", () => ({
  logAudit: mockLogAudit,
  logError: mockLogError,
}));

vi.mock("@/lib/env", () => ({
  env: { NEXT_PUBLIC_SITE_URL: "https://example.test" },
}));

vi.mock("@/lib/security/client-ip", () => ({
  getClientIp: mockGetClientIp,
}));

import { POST } from "@/app/api/auth/logout/route";

function makeRequest(headers: Record<string, string | null>): NextRequest {
  return {
    headers: {
      get: (key: string) => headers[key.toLowerCase()] ?? null,
    },
  } as unknown as NextRequest;
}

beforeEach(() => {
  vi.clearAllMocks();
  mockGetUser.mockResolvedValue({ data: { user: { id: "user-123" } } });
  mockSignOut.mockResolvedValue({ error: null });
  mockGetClientIp.mockReturnValue("1.2.3.4");
});

describe("POST /api/auth/logout — origin/referer CSRF gate", () => {
  it("allows when origin matches the site origin", async () => {
    const res = await POST(makeRequest({ origin: "https://example.test" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(mockSignOut).toHaveBeenCalledTimes(1);
  });

  it("allows when referer matches even if origin is absent", async () => {
    const res = await POST(makeRequest({ referer: "https://example.test/account" }));
    expect(res.status).toBe(200);
    expect(mockSignOut).toHaveBeenCalledTimes(1);
  });

  it("rejects with 403 when a header is present but neither matches", async () => {
    const res = await POST(makeRequest({ origin: "https://evil.test" }));
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ ok: false, error: "origin_mismatch" });
    expect(mockSignOut).not.toHaveBeenCalled();
    expect(mockLogError).toHaveBeenCalledWith(
      "auth.logout",
      "origin_mismatch",
      expect.objectContaining({ origin: "https://evil.test" }),
    );
  });

  it("allows (fail-open) when neither origin nor referer is present", async () => {
    const res = await POST(makeRequest({}));
    expect(res.status).toBe(200);
    expect(mockSignOut).toHaveBeenCalledTimes(1);
  });
});

describe("POST /api/auth/logout — audit attribution", () => {
  it("writes a LOGOUT audit row for the pre-signOut user with IP", async () => {
    await POST(makeRequest({ origin: "https://example.test" }));
    expect(mockLogAudit).toHaveBeenCalledWith({
      userId: "user-123",
      action: AUDIT_ACTIONS.LOGOUT,
      entityType: ENTITY_TYPES.AUTH,
      ipAddress: "1.2.3.4",
    });
  });

  it("does NOT write an audit row when there is no authenticated user", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } });
    const res = await POST(makeRequest({ origin: "https://example.test" }));
    expect(res.status).toBe(200);
    expect(mockLogAudit).not.toHaveBeenCalled();
  });
});

describe("POST /api/auth/logout — fail-safe (always 200)", () => {
  it("returns 200 and logs when signOut returns an error", async () => {
    mockSignOut.mockResolvedValue({ error: { message: "boom" } });
    const res = await POST(makeRequest({ origin: "https://example.test" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(mockLogError).toHaveBeenCalledWith(
      "auth.logout",
      "signOut returned error",
      expect.objectContaining({ message: "boom" }),
    );
  });

  it("returns 200 and logs when signOut throws", async () => {
    mockSignOut.mockRejectedValue(new Error("network down"));
    const res = await POST(makeRequest({ origin: "https://example.test" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(mockLogError).toHaveBeenCalledWith(
      "auth.logout",
      "signOut threw",
      expect.objectContaining({ message: "network down" }),
    );
  });
});
