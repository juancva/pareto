// @vitest-environment node

import { describe, it, expect, vi, beforeEach } from "vitest";
import { type NextRequest } from "next/server";

const { mockActor, mockSignOut, mockLogAudit, mockLogError, mockGetClientIp } = vi.hoisted(() => ({
  mockActor: vi.fn(),
  mockSignOut: vi.fn(),
  mockLogAudit: vi.fn(),
  mockLogError: vi.fn(),
  mockGetClientIp: vi.fn(),
}));

vi.mock("@/lib/auth/load-my-profile", () => ({ loadMyProfile: mockActor }));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn().mockResolvedValue({
    auth: { signOut: mockSignOut },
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
  mockActor.mockResolvedValue({ ok: true, profile: { id: "user-123", is_active: false } });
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

  it("logs the origins only, because a path or a query can carry private data", async () => {
    await POST(makeRequest({ origin: "null", referer: "https://evil.test/reset?token=secret" }));
    expect(mockLogError).toHaveBeenCalledWith("auth.logout", "origin_mismatch", {
      origin: "unreadable",
      referer: "https://evil.test",
    });
  });

  it("allows (fail-open) when neither origin nor referer is present", async () => {
    const res = await POST(makeRequest({}));
    expect(res.status).toBe(200);
    expect(mockSignOut).toHaveBeenCalledTimes(1);
  });
});

describe("POST /api/auth/logout, scope", () => {
  it("ends the session of this browser and leaves the other devices signed in", async () => {
    await POST(makeRequest({ origin: "https://example.test" }));
    expect(mockSignOut).toHaveBeenCalledExactlyOnceWith({ scope: "local" });
  });
});

describe("POST /api/auth/logout — audit attribution", () => {
  it("writes a LOGOUT audit row for the pre-signOut user with IP", async () => {
    await POST(makeRequest({ origin: "https://example.test" }));
    expect(mockLogAudit).toHaveBeenCalledWith({
      userId: "user-123",
      action: "logout",
      entityType: "auth",
      ipAddress: "1.2.3.4",
    });
  });

  it("does NOT write an audit row when there is no authenticated user", async () => {
    mockActor.mockResolvedValue({
      ok: false,
      error: { message: "Not authenticated", code: "28000" },
    });
    const res = await POST(makeRequest({ origin: "https://example.test" }));
    expect(res.status).toBe(200);
    expect(mockLogAudit).not.toHaveBeenCalled();
    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(mockLogError).not.toHaveBeenCalled();
  });
});

describe("POST /api/auth/logout — fail-safe (always 200)", () => {
  it("returns 200 and logs when signOut returns an error", async () => {
    mockSignOut.mockResolvedValue({ error: { message: "boom" } });
    const res = await POST(makeRequest({ origin: "https://example.test" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(mockLogAudit).not.toHaveBeenCalled();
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
    expect(mockLogAudit).not.toHaveBeenCalled();
    expect(mockLogError).toHaveBeenCalledWith(
      "auth.logout",
      "signOut threw",
      expect.objectContaining({ message: "network down" }),
    );
  });
});
