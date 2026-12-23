import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";

const { mockGetClaims, mockRpc, mockAfter } = vi.hoisted(() => ({
  mockGetClaims: vi.fn(),
  mockRpc: vi.fn(),
  mockAfter: vi.fn(),
}));

vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  after: mockAfter,
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(() => ({
    auth: {
      getClaims: mockGetClaims,
    },
    rpc: mockRpc,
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

function makeRequest(pathname: string, method = "GET"): NextRequest {
  const url = new URL(`http://localhost:3000${pathname}`);
  return new NextRequest(url.toString(), { method });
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
    mockRpc.mockResolvedValue({ error: null });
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

  it("keeps the server alive until the activity of the person is saved, without waiting for it", async () => {
    let finishWrite!: (result: { error: null }) => void;
    mockRpc.mockReturnValue(
      new Promise((resolve) => {
        finishWrite = resolve;
      }),
    );
    mockGetClaims.mockResolvedValue({ data: { claims: { sub: "user-123" } } });

    await updateSession(makeRequest("/portal/dashboard"));

    expect(mockAfter).toHaveBeenCalledOnce();
    const onSaved = vi.fn();
    const keptAlive = (mockAfter.mock.calls[0]![0] as Promise<void>).then(onSaved);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(onSaved).not.toHaveBeenCalled();
    finishWrite({ error: null });
    await keptAlive;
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

  describe("a signed-in person who opens /login", () => {
    async function locationFor(path: string, app_role?: string, method?: string) {
      mockGetClaims.mockResolvedValue({ data: { claims: { sub: "user-1", app_role } } });
      const location = (await updateSession(makeRequest(path, method))).headers.get("location");
      return location?.replace("http://localhost:3000", "") ?? null;
    }

    it.each([
      ["/login", "standard", "/portal/dashboard"],
      ["/login", "admin", "/admin/dashboard"],
      ["/login", undefined, "/portal/dashboard"],
      [
        "/login?email=a%40b.co&return-url=%2Fportal%2Faccount%3Ftab%3D1",
        "admin",
        "/portal/account?tab=1",
      ],
      ["/login?return-url=https%3A%2F%2Fevil.com", "standard", "/portal/dashboard"],
      ["/login?return-url=%2Flogin", "standard", "/portal/dashboard"],
      ["/login?return-url=/.//evil.com", "standard", "/portal/dashboard"],
      ["/login?return-url=/x/..//evil.com", "admin", "/admin/dashboard"],
      ["/login?return-url=/logout", "standard", "/portal/dashboard"],
      ["/login?return-url=/logout/", "standard", "/portal/dashboard"],
      ["/login?return-url=/./logout", "standard", "/portal/dashboard"],
      ["/login?return-url=/x/../login?a=1", "standard", "/portal/dashboard"],
    ])("goes from %s as %s to %s", async (path, role, destination) => {
      expect(await locationFor(path, role)).toBe(destination);
    });

    it.each(["deactivated", "session-ended"])(
      "stays when a guard sent them there because of %s, or it would loop",
      async (reason) => {
        expect(await locationFor(`/login?reason=${reason}`, "standard")).toBeNull();
      },
    );

    it("keeps the server actions that the login page sends once it signed in", async () => {
      expect(await locationFor("/login", "standard", "POST")).toBeNull();
    });
  });

  describe("supabaseResponse cookie contract", () => {
    const NO_STORE = { "Cache-Control": "private, no-store", Expires: "0", Pragma: "no-cache" };

    function writeSessionCookie(value: string, claims: Record<string, unknown> | null) {
      mockGetClaims.mockImplementation(async () => {
        const { cookies } = vi.mocked(createServerClient).mock.lastCall![2];
        await cookies.setAll!(
          [{ name: "sb-auth-token", value, options: { path: "/", httpOnly: true } }],
          NO_STORE,
        );
        return { data: { claims } };
      });
    }

    it.each([
      ["a redirect to /login", "/portal/dashboard", null],
      ["a redirect off /admin", "/admin/users", { sub: "user-1", app_role: "standard" }],
      ["a normal page", "/portal/dashboard", { sub: "user-1" }],
    ])("tells a CDN not to store %s that sets the session cookie", async (_case, path, claims) => {
      writeSessionCookie("refreshed", claims);

      const res = await updateSession(makeRequest(path));

      expect(Object.fromEntries(res.headers)).toMatchObject({
        "cache-control": "private, no-store",
        expires: "0",
        pragma: "no-cache",
      });
    });

    it("keeps the cookies and the headers of an earlier write when Auth writes twice", async () => {
      mockGetClaims.mockImplementation(async () => {
        const { cookies } = vi.mocked(createServerClient).mock.lastCall![2];
        await cookies.setAll!([{ name: "first", value: "1", options: { path: "/" } }], NO_STORE);
        await cookies.setAll!([{ name: "second", value: "2", options: { path: "/" } }], {});
        return { data: { claims: null } };
      });

      const res = await updateSession(makeRequest("/portal/dashboard"));

      expect(res.cookies.getAll().map(({ name }) => name)).toEqual(["first", "second"]);
      expect(res.headers.get("cache-control")).toBe("private, no-store");
    });

    it("keeps the refreshed session when it redirects a non-admin away from /admin", async () => {
      writeSessionCookie("refreshed", { sub: "user-1", app_role: "standard" });

      const res = await updateSession(makeRequest("/admin/users"));

      expect(res.status).toBe(307);
      expect(res.cookies.get("sb-auth-token")).toMatchObject({
        value: "refreshed",
        path: "/",
        httpOnly: true,
      });
    });

    it("clears a dead session in the browser when it redirects to /login", async () => {
      writeSessionCookie("", null);

      const res = await updateSession(makeRequest("/portal/dashboard"));

      expect(res.status).toBe(307);
      expect(res.cookies.get("sb-auth-token")).toMatchObject({ value: "", path: "/" });
    });

    it("sends the refreshed session cookie to the browser and to the page it renders", async () => {
      writeSessionCookie("refreshed", { sub: "user-xyz" });

      const res = await updateSession(makeRequest("/portal/dashboard"));

      expect(res.cookies.get("sb-auth-token")).toMatchObject({
        value: "refreshed",
        path: "/",
        httpOnly: true,
      });
      expect(res.headers.get("x-middleware-request-cookie")).toContain("sb-auth-token=refreshed");
    });
  });

  describe("admin edge-gate (ADR-0129 — app_role claim)", () => {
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

    it("lets an ABSENT app_role claim through, so the server guard reads the real role", async () => {
      mockGetClaims.mockResolvedValue({ data: { claims: { sub: "user-2" } } });

      const res = await updateSession(makeRequest("/admin/users"));

      expect(res.headers.get("location")).toBeNull();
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
