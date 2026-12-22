/**
 * Unit tests for lib/supabase/proxy.ts — the session-proxy middleware.
 * P0 deploy gate: every unauthenticated request to a protected route must redirect
 * to /login. Failures leave all protected pages wide open.
 *
 * Public surface tested:
 *   - isPublicRoute(pathname): route allowlist logic
 *   - PUBLIC_ROUTES, PUBLIC_FILES: exported constants
 *   - updateSession(request): session check + redirect/pass-through
 *
 * Mocking strategy:
 *   - @supabase/ssr createServerClient mocked at the JS SDK boundary
 *   - @/lib/env mocked so the t3-env validator does not require real env vars
 *   - next/server NextRequest/NextResponse used directly (real implementations)
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest, NextResponse } from "next/server";

const { mockGetClaims } = vi.hoisted(() => ({
  mockGetClaims: vi.fn(),
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(() => ({
    auth: {
      getClaims: mockGetClaims,
    },
    // touch_user_activity fire-and-forget called inside updateSession on every
    // authenticated non-public, non-API request. Mock returns a resolved promise
    // so the .then(...) handler is a no-op in tests.
    rpc: vi.fn(() => Promise.resolve({ error: null })),
  })),
}));

vi.mock("@/lib/env", () => ({
  env: {
    NEXT_PUBLIC_SUPABASE_URL: "http://localhost:54321",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "anon-key-test",
  },
}));

import {
  isApiRoute,
  isPublicRoute,
  PUBLIC_ROUTES,
  PUBLIC_FILES,
  updateSession,
} from "@/lib/supabase/proxy";
import { MARKETING_PUBLIC_PREFIXES } from "@/lib/marketing/site-config";
import { DEFAULT_AUTHENTICATED_ROUTE } from "@/lib/auth/redirect";

function makeRequest(pathname: string): NextRequest {
  const url = new URL(`http://localhost:3000${pathname}`);
  return new NextRequest(url.toString());
}

describe("isPublicRoute", () => {
  describe("PUBLIC_ROUTES exact and prefix matches", () => {
    it("returns true for '/'", () => {
      expect(isPublicRoute("/")).toBe(true);
    });

    it("returns false for a path that starts with '/' but is not just '/'", () => {
      expect(isPublicRoute("/anything")).toBe(false);
    });

    it.each([
      "/login",
      "/sign-up",
      "/forgot-password",
      "/update-password",
      "/sign-up-success",
      "/error",
      "/confirm",
      "/callback",
      "/logout",
      "/legal",
    ])("returns true for exact PUBLIC_ROUTES entry: %s", (route) => {
      expect(isPublicRoute(route)).toBe(true);
    });

    // Only PUBLIC_ROUTES (prefix-match: `/`, `/legal`, marketing) expose
    // descendants. PUBLIC_AUTH_ROUTES are exact-match per the "descendant trap"
    // closure (commit c4485c42, ADR slice 8). The companion regression suite
    // for the auth-route side lives in `tests/unit/auth/proxy-public-routes.test.ts`.
    it.each(["/legal/terms", "/legal/privacy"])(
      "returns true for paths under a PUBLIC_ROUTES prefix: %s",
      (path) => {
        expect(isPublicRoute(path)).toBe(true);
      },
    );

    it.each(["/login/sso", "/error/details", "/callback/oauth", "/logout/confirm"])(
      "returns false for descendants of PUBLIC_AUTH_ROUTES (exact-match only): %s",
      (path) => {
        expect(isPublicRoute(path)).toBe(false);
      },
    );
  });

  describe("protected routes", () => {
    it("returns false for /portal/dashboard", () => {
      expect(isPublicRoute("/portal/dashboard")).toBe(false);
    });

    it("returns false for /admin/users", () => {
      expect(isPublicRoute("/admin/users")).toBe(false);
    });

    it("returns false for /account", () => {
      expect(isPublicRoute("/account")).toBe(false);
    });

    it("returns false for /settings", () => {
      expect(isPublicRoute("/settings")).toBe(false);
    });
  });

  describe("PUBLIC_FILES exact matches", () => {
    it.each(["/robots.txt", "/sitemap.xml", "/manifest.json"])(
      "returns true for exact PUBLIC_FILES entry: %s",
      (file) => {
        expect(isPublicRoute(file)).toBe(true);
      },
    );

    it("returns false for a similar but non-exact path like /robots.txt.bak", () => {
      expect(isPublicRoute("/robots.txt.bak")).toBe(false);
    });

    it("returns false for /favicon.png (not in PUBLIC_FILES)", () => {
      expect(isPublicRoute("/favicon.png")).toBe(false);
    });
  });

  describe("MARKETING_PUBLIC_PREFIXES", () => {
    // The template ships with MARKETING_ROUTES empty by default (see
    // lib/marketing/site-config.ts). These tests assert integration once a
    // fork adds at least one route; `it.skipIf` avoids false negatives on
    // a fresh template.
    const hasMarketingRoutes = MARKETING_PUBLIC_PREFIXES.length > 0;
    const firstPrefix = MARKETING_PUBLIC_PREFIXES[0] ?? "";

    it.skipIf(!hasMarketingRoutes)("returns true for the first marketing prefix", () => {
      expect(isPublicRoute(firstPrefix)).toBe(true);
    });

    it.skipIf(!hasMarketingRoutes)(
      "returns true for a path nested under a marketing prefix",
      () => {
        expect(isPublicRoute(`${firstPrefix}/getting-started`)).toBe(true);
      },
    );

    it("includes all MARKETING_PUBLIC_PREFIXES in PUBLIC_ROUTES", () => {
      for (const prefix of MARKETING_PUBLIC_PREFIXES) {
        expect((PUBLIC_ROUTES as readonly string[]).includes(prefix)).toBe(true);
      }
    });
  });

  describe("isApiRoute", () => {
    it("returns true for /api exact", () => {
      expect(isApiRoute("/api")).toBe(true);
    });

    it.each(["/api/example", "/api/health", "/api/v1/users"])(
      "returns true for nested API path: %s",
      (path) => {
        expect(isApiRoute(path)).toBe(true);
      },
    );

    it("returns false for /apitest (does not match /api/ prefix)", () => {
      expect(isApiRoute("/apitest")).toBe(false);
    });

    it("returns false for /portal/api (substring, not prefix)", () => {
      expect(isApiRoute("/portal/api")).toBe(false);
    });

    it("returns false for /portal/dashboard", () => {
      expect(isApiRoute("/portal/dashboard")).toBe(false);
    });
  });

  describe("trailing slash edge cases", () => {
    // /login itself is in PUBLIC_AUTH_ROUTES (exact-match). With the trailing
    // slash it becomes a descendant, which under the post-ADR contract is no
    // longer public — Next.js usually normalises `/login/` to `/login` before
    // the proxy ever sees it, but if it ever does land here, the safe default
    // is to require auth (closes the descendant trap).
    it("treats /login/ as a descendant of /login (auth required)", () => {
      expect(isPublicRoute("/login/")).toBe(false);
    });

    it("treats /portal/ as protected", () => {
      expect(isPublicRoute("/portal/")).toBe(false);
    });
  });

  describe("PUBLIC_FILES constant shape", () => {
    it("is a non-empty array containing only absolute paths", () => {
      expect(PUBLIC_FILES.length).toBeGreaterThan(0);
      for (const f of PUBLIC_FILES) {
        expect(f.startsWith("/")).toBe(true);
      }
    });
  });
});

describe("updateSession", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("authenticated session", () => {
    it("returns a NextResponse (passes through) when the user has claims", async () => {
      mockGetClaims.mockResolvedValue({ data: { claims: { sub: "user-123" } } });
      const req = makeRequest("/portal/dashboard");

      const res = await updateSession(req);

      expect(res).toBeInstanceOf(NextResponse);
      expect(res.status).not.toBe(307);
      expect(res.headers.get("location")).toBeNull();
    });

    it("does not redirect an authenticated request to a protected route", async () => {
      mockGetClaims.mockResolvedValue({ data: { claims: { sub: "user-abc" } } });
      const req = makeRequest("/portal/dashboard");

      const res = await updateSession(req);

      expect(res.headers.get("location")).toBeNull();
    });
  });

  describe("unauthenticated session on protected route", () => {
    it("redirects to /login when getClaims returns no claims", async () => {
      mockGetClaims.mockResolvedValue({ data: { claims: null } });
      const req = makeRequest("/portal/dashboard");

      const res = await updateSession(req);

      expect(res.status).toBe(307);
      const location = res.headers.get("location");
      expect(location).not.toBeNull();
      expect(new URL(location!).pathname).toBe("/login");
    });

    it("includes return-url param pointing to the originally requested path", async () => {
      mockGetClaims.mockResolvedValue({ data: { claims: null } });
      const req = makeRequest("/portal/dashboard");

      const res = await updateSession(req);

      const location = new URL(res.headers.get("location")!);
      expect(location.searchParams.get("return-url")).toBe("/portal/dashboard");
    });

    it("redirects to /login for /admin/users without a session", async () => {
      mockGetClaims.mockResolvedValue({ data: { claims: null } });
      const req = makeRequest("/admin/users");

      const res = await updateSession(req);

      expect(res.status).toBe(307);
      expect(new URL(res.headers.get("location")!).pathname).toBe("/login");
    });
  });

  describe("unauthenticated session on API route (must not redirect)", () => {
    it("does not redirect /api/example when no session — handler enforces 401", async () => {
      mockGetClaims.mockResolvedValue({ data: { claims: null } });
      const req = makeRequest("/api/example");

      const res = await updateSession(req);

      expect(res.headers.get("location")).toBeNull();
      expect(res.status).not.toBe(307);
    });

    it("does not redirect any /api/* path when no session", async () => {
      mockGetClaims.mockResolvedValue({ data: { claims: null } });
      const req = makeRequest("/api/v1/anything");

      const res = await updateSession(req);

      expect(res.headers.get("location")).toBeNull();
    });
  });

  describe("unauthenticated session on public route", () => {
    it("does not redirect when the route is /login (no session present)", async () => {
      mockGetClaims.mockResolvedValue({ data: { claims: null } });
      const req = makeRequest("/login");

      const res = await updateSession(req);

      expect(res.headers.get("location")).toBeNull();
    });

    it("does not redirect for / even without a session", async () => {
      mockGetClaims.mockResolvedValue({ data: { claims: null } });
      const req = makeRequest("/");

      const res = await updateSession(req);

      expect(res.headers.get("location")).toBeNull();
    });

    it.skipIf(MARKETING_PUBLIC_PREFIXES.length === 0)(
      "does not redirect for a marketing prefix route without a session",
      async () => {
        mockGetClaims.mockResolvedValue({ data: { claims: null } });
        const firstMarketingPrefix = MARKETING_PUBLIC_PREFIXES[0]!;
        const req = makeRequest(firstMarketingPrefix);

        const res = await updateSession(req);

        expect(res.headers.get("location")).toBeNull();
      },
    );
  });

  describe("supabaseResponse cookie contract", () => {
    it("returns a response that has the cookies from the supabase client (contract: always return supabaseResponse)", async () => {
      mockGetClaims.mockResolvedValue({ data: { claims: { sub: "user-xyz" } } });
      const req = makeRequest("/portal/dashboard");

      const res = await updateSession(req);

      expect(res).toBeInstanceOf(NextResponse);
      expect(typeof res.cookies).toBe("object");
    });
  });

  // ADR-0129: the proxy edge-gates /admin/* on the app_role JWT claim as a
  // fast-path UX optimization. requireRole("admin") in admin/layout.tsx is the
  // real boundary (see route-guards.test.ts). Fail-safe direction: an absent or
  // unknown claim is treated as NON-admin so a fork without the hook degrades to
  // a redirect here, never to silent admin access.
  describe("admin edge-gate (ADR-0129 — app_role claim, fail-safe)", () => {
    it("passes an admin claim through to /admin/*", async () => {
      mockGetClaims.mockResolvedValue({
        data: { claims: { sub: "admin-1", app_role: "admin" } },
      });
      const req = makeRequest("/admin/users");

      const res = await updateSession(req);

      expect(res.headers.get("location")).toBeNull();
      expect(res.status).not.toBe(307);
    });

    it("redirects a non-admin claim away from /admin/* to the default route", async () => {
      mockGetClaims.mockResolvedValue({
        data: { claims: { sub: "user-1", app_role: "standard" } },
      });
      const req = makeRequest("/admin/users");

      const res = await updateSession(req);

      expect(res.status).toBe(307);
      expect(new URL(res.headers.get("location")!).pathname).toBe(DEFAULT_AUTHENTICATED_ROUTE);
    });

    it("redirects an ABSENT app_role claim away from /admin/* (fail-safe)", async () => {
      mockGetClaims.mockResolvedValue({ data: { claims: { sub: "user-2" } } });
      const req = makeRequest("/admin");

      const res = await updateSession(req);

      expect(res.status).toBe(307);
      expect(new URL(res.headers.get("location")!).pathname).toBe(DEFAULT_AUTHENTICATED_ROUTE);
    });

    it("drops any leftover query string when bouncing a non-admin off /admin/*", async () => {
      mockGetClaims.mockResolvedValue({
        data: { claims: { sub: "user-3", app_role: "standard" } },
      });
      const req = makeRequest("/admin/users?tab=invites");

      const res = await updateSession(req);

      const location = new URL(res.headers.get("location")!);
      expect(location.pathname).toBe(DEFAULT_AUTHENTICATED_ROUTE);
      expect(location.search).toBe("");
    });

    it("does not gate a non-admin claim on a non-admin route", async () => {
      mockGetClaims.mockResolvedValue({
        data: { claims: { sub: "user-4", app_role: "standard" } },
      });
      const req = makeRequest("/portal/dashboard");

      const res = await updateSession(req);

      expect(res.headers.get("location")).toBeNull();
    });
  });
});
