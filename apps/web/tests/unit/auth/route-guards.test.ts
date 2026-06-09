/**
 * Unit tests for server-side auth guards.
 * Tests requireAuth(), requireActiveUser(), and requireRole() redirect behavior.
 *
 * Next.js redirect() throws a NEXT_REDIRECT error internally.
 * In tests the mock must also throw, otherwise guard code continues executing
 * after the redirect call and crashes on null references.
 * Pattern: assert redirect was called with the correct URL (not that it throws).
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { redirect } from "next/navigation";

const { mockRpc, mockGetClaims } = vi.hoisted(() => ({
  mockRpc: vi.fn().mockResolvedValue({ data: null, error: null }),
  mockGetClaims: vi.fn().mockResolvedValue({ data: { claims: null }, error: null }),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn().mockResolvedValue({
    rpc: mockRpc,
    auth: {
      getClaims: mockGetClaims,
    },
  }),
}));

vi.mock("@/lib/logging", () => ({
  logError: vi.fn(),
}));

import { requireAuth, requireActiveUser, requireRole } from "@/lib/auth/guards";

const mockRedirect = vi.mocked(redirect);

/**
 * Next.js redirect() throws NEXT_REDIRECT internally — guards rely on this to stop
 * execution. Without throwing here, code after redirect() would continue and crash.
 */
function makeRedirectThrow() {
  mockRedirect.mockImplementation((url) => {
    const error = new Error(String(url)) as Error & { digest?: string };
    error.digest = "NEXT_REDIRECT";
    throw error;
  });
}

const ACTIVE_PROFILE = {
  id: "user-123",
  organization_id: null,
  organization_name: null,
  email: "carlos.mendez@example.com",
  first_name: "Carlos",
  last_name: "Mendez",
  avatar_url: null,
  timezone: "America/Bogota",
  app_role: "standard" as const,
  is_active: true,
  deactivated_at: null,
  created_at: "2025-03-01T08:00:00Z",
  updated_at: "2025-03-01T08:00:00Z",
  org_role: "member" as const,
};

const ADMIN_PROFILE = {
  ...ACTIVE_PROFILE,
  id: "admin-456",
  email: "admin@example.com",
  app_role: "admin" as const,
};

const DEACTIVATED_PROFILE = {
  ...ACTIVE_PROFILE,
  is_active: false,
  deactivated_at: "2025-06-01T00:00:00Z",
};

describe("requireAuth", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns JWT claims when the user has a valid session", async () => {
    const mockClaims = {
      sub: "user-123",
      email: "carlos.mendez@example.com",
      role: "authenticated",
    };
    mockGetClaims.mockResolvedValueOnce({ data: { claims: mockClaims }, error: null });

    const claims = await requireAuth();

    expect(claims).toEqual(mockClaims);
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it("calls redirect('/login') when no session exists", async () => {
    makeRedirectThrow();
    mockGetClaims.mockResolvedValueOnce({ data: { claims: null }, error: null });

    try {
      await requireAuth();
    } catch {
      // NEXT_REDIRECT throws — caught here
    }

    expect(mockRedirect).toHaveBeenCalledWith("/login");
  });
});

describe("requireActiveUser", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns profile when user is active", async () => {
    mockRpc.mockResolvedValueOnce({ data: ACTIVE_PROFILE, error: null });

    const result = await requireActiveUser();

    expect(result.profile).toMatchObject({ id: "user-123", is_active: true });
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it("calls redirect('/login?reason=deactivated') when is_active is false", async () => {
    makeRedirectThrow();
    mockRpc.mockResolvedValueOnce({ data: DEACTIVATED_PROFILE, error: null });

    try {
      await requireActiveUser();
    } catch {
      // NEXT_REDIRECT
    }

    expect(mockRedirect).toHaveBeenCalledWith("/login?reason=deactivated");
  });

  it("calls redirect('/login') when RPC returns an error", async () => {
    makeRedirectThrow();
    mockRpc.mockResolvedValueOnce({
      data: null,
      error: { message: "Not authenticated", code: "28000" },
    });

    try {
      await requireActiveUser();
    } catch {
      // NEXT_REDIRECT
    }

    expect(mockRedirect).toHaveBeenCalledWith("/login");
  });

  it("calls redirect('/login') when RPC returns null data with no error", async () => {
    makeRedirectThrow();
    mockRpc.mockResolvedValueOnce({ data: null, error: null });

    try {
      await requireActiveUser();
    } catch {
      // NEXT_REDIRECT
    }

    expect(mockRedirect).toHaveBeenCalledWith("/login");
  });

  it("calls redirect('/login') when RPC throws an exception", async () => {
    makeRedirectThrow();
    mockRpc.mockRejectedValueOnce(new Error("Network failure"));

    try {
      await requireActiveUser();
    } catch {
      // NEXT_REDIRECT
    }

    expect(mockRedirect).toHaveBeenCalledWith("/login");
  });
});

describe("requireRole", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns profile when role matches required role", async () => {
    mockRpc.mockResolvedValueOnce({ data: ADMIN_PROFILE, error: null });

    const result = await requireRole("admin");

    expect(result.profile.app_role).toBe("admin");
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it("calls redirect('/portal/dashboard') when role does not match (default redirectTo)", async () => {
    makeRedirectThrow();
    // User has 'standard' role but 'admin' is required
    mockRpc.mockResolvedValueOnce({ data: ACTIVE_PROFILE, error: null });

    try {
      await requireRole("admin");
    } catch {
      // NEXT_REDIRECT
    }

    expect(mockRedirect).toHaveBeenCalledWith("/portal/dashboard");
  });

  it("calls redirect to custom path when options.redirectTo is provided", async () => {
    makeRedirectThrow();
    mockRpc.mockResolvedValueOnce({ data: ACTIVE_PROFILE, error: null });

    try {
      await requireRole("admin", { redirectTo: "/dashboard" });
    } catch {
      // NEXT_REDIRECT
    }

    expect(mockRedirect).toHaveBeenCalledWith("/dashboard");
  });

  it("calls redirect('/login?reason=deactivated') before role check when user is deactivated", async () => {
    makeRedirectThrow();
    mockRpc.mockResolvedValueOnce({ data: DEACTIVATED_PROFILE, error: null });

    try {
      await requireRole("admin");
    } catch {
      // NEXT_REDIRECT from deactivation check inside requireActiveUser
    }

    expect(mockRedirect).toHaveBeenCalledWith("/login?reason=deactivated");
  });

  // ADR-0129: the app_role JWT claim is an optimization for the proxy edge-gate,
  // never a hard dependency. requireRole reads the role from the DB (get_my_profile),
  // so it is the correctness floor regardless of what the claim says. These two
  // tests lock that the floor is claim-independent: the default mockGetClaims here
  // returns null claims (simulating an absent/stale claim, e.g. a fork without the
  // hook enabled), yet the guard still admits a real admin and bounces a non-admin.
  it("admits an admin via the DB profile even when the JWT app_role claim is absent (claim is optimization only)", async () => {
    mockRpc.mockResolvedValueOnce({ data: ADMIN_PROFILE, error: null });

    const result = await requireRole("admin");

    expect(result.profile.app_role).toBe("admin");
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it("bounces a non-admin via the DB profile even when the JWT app_role claim is absent/stale (server floor survives)", async () => {
    makeRedirectThrow();
    // Claim absent (default null) but the DB says 'standard' — the floor catches it
    // independently of the proxy edge-gate.
    mockRpc.mockResolvedValueOnce({ data: ACTIVE_PROFILE, error: null });

    try {
      await requireRole("admin");
    } catch {
      // NEXT_REDIRECT
    }

    expect(mockRedirect).toHaveBeenCalledWith("/portal/dashboard");
  });
});
