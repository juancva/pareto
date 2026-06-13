import { describe, it, expect, vi, beforeEach } from "vitest";
import { ADMIN_ROUTES, PORTAL_ROUTES } from "@/lib/routes";
import { DEFAULT_AUTHENTICATED_ROUTE } from "@/lib/auth/redirect";

const { mockResolveRedirectByRole } = vi.hoisted(() => ({
  mockResolveRedirectByRole: vi.fn(),
}));

// Isolate the unit: the DB-fallback branch delegates to resolveRedirectByRole,
// which has its own test suite. Mock it so these tests assert the branching
// decision (claim vs fallback), not the round-trip mechanics + fake timers.
vi.mock("@/lib/auth/redirect-by-role", () => ({
  resolveRedirectByRole: mockResolveRedirectByRole,
}));

import { resolveDestination, getAppRoleClaim } from "@/lib/auth/resolve-destination";

const DEFAULT = DEFAULT_AUTHENTICATED_ROUTE;

function makeSupabase(claim?: string | null, rpcResult?: unknown) {
  return {
    auth: {
      getClaims: vi
        .fn()
        .mockResolvedValue(
          claim === undefined
            ? { data: { claims: {} } }
            : { data: { claims: { app_role: claim } } },
        ),
    },
    rpc: vi.fn().mockResolvedValue(rpcResult),
  } as never;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("resolveDestination", () => {
  describe("claim present (zero round-trip)", () => {
    it("routes an admin claim to the admin dashboard", async () => {
      const result = await resolveDestination({
        role: "admin",
        returnUrl: DEFAULT,
        supabase: makeSupabase(),
      });
      expect(result).toBe(ADMIN_ROUTES.dashboard);
      expect(mockResolveRedirectByRole).not.toHaveBeenCalled();
    });

    it("routes a standard claim to the default route", async () => {
      const result = await resolveDestination({
        role: "standard",
        returnUrl: DEFAULT,
        supabase: makeSupabase(),
      });
      expect(result).toBe(DEFAULT);
      expect(mockResolveRedirectByRole).not.toHaveBeenCalled();
    });
  });

  describe("claim absent → DB fallback (optimization, not dependency)", () => {
    it("falls back to resolveRedirectByRole and resolves admin from the DB", async () => {
      mockResolveRedirectByRole.mockResolvedValue(ADMIN_ROUTES.dashboard);
      const supabase = makeSupabase();

      const result = await resolveDestination({ role: null, returnUrl: DEFAULT, supabase });

      expect(result).toBe(ADMIN_ROUTES.dashboard);
      expect(mockResolveRedirectByRole).toHaveBeenCalledWith(supabase, DEFAULT);
    });

    it("falls back and resolves the default route for a non-admin DB profile", async () => {
      mockResolveRedirectByRole.mockResolvedValue(DEFAULT);

      const result = await resolveDestination({
        role: undefined,
        returnUrl: DEFAULT,
        supabase: makeSupabase(),
      });

      expect(result).toBe(DEFAULT);
      expect(mockResolveRedirectByRole).toHaveBeenCalledOnce();
    });
  });

  describe("explicit non-default return-url wins over role", () => {
    it("respects an explicit return-url even for an admin claim", async () => {
      const result = await resolveDestination({
        role: "admin",
        returnUrl: PORTAL_ROUTES.account,
        supabase: makeSupabase(),
      });
      expect(result).toBe(PORTAL_ROUTES.account);
      expect(mockResolveRedirectByRole).not.toHaveBeenCalled();
    });

    it("respects an explicit return-url without a DB round-trip when the claim is absent", async () => {
      const result = await resolveDestination({
        role: null,
        returnUrl: "/account",
        supabase: makeSupabase(),
      });
      expect(result).toBe("/account");
      expect(mockResolveRedirectByRole).not.toHaveBeenCalled();
    });
  });
});

describe("getAppRoleClaim", () => {
  it("returns the app_role claim when present", async () => {
    const role = await getAppRoleClaim(makeSupabase("admin"));
    expect(role).toBe("admin");
  });

  it("returns null when the claim is absent", async () => {
    const role = await getAppRoleClaim(makeSupabase());
    expect(role).toBeNull();
  });

  it("returns null when getClaims throws", async () => {
    const supabase = {
      auth: { getClaims: vi.fn().mockRejectedValue(new Error("network")) },
    } as never;
    const role = await getAppRoleClaim(supabase);
    expect(role).toBeNull();
  });
});
