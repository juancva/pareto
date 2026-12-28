// @vitest-environment node

import { describe, it, expect } from "vitest";
import { RELOGIN_AUTH_ROUTES, TERMINAL_AUTH_ROUTES, PUBLIC_AUTH_ROUTES } from "@/lib/auth/routes";
import { validateRedirectUrl, DEFAULT_AUTHENTICATED_ROUTE } from "@/lib/auth/redirect";

describe("auth route taxonomy", () => {
  it("RELOGIN_AUTH_ROUTES and TERMINAL_AUTH_ROUTES are disjoint", () => {
    const relogin = new Set<string>(RELOGIN_AUTH_ROUTES);
    const overlap = TERMINAL_AUTH_ROUTES.filter((r) => relogin.has(r));
    expect(overlap).toEqual([]);
  });

  it("opens exactly these auth pages to a visitor without a session", () => {
    expect([...PUBLIC_AUTH_ROUTES].sort()).toEqual([
      "/callback",
      "/confirm",
      "/error",
      "/forgot-password",
      "/login",
      "/logout",
      "/sign-up",
      "/update-password",
    ]);
  });
});

describe("validateRedirectUrl x taxonomy", () => {
  describe.each([...RELOGIN_AUTH_ROUTES, "/logout"])("rejects %s as return-url", (route) => {
    it("exact match", () => {
      expect(validateRedirectUrl(route)).toBe(DEFAULT_AUTHENTICATED_ROUTE);
    });

    it("with query string", () => {
      expect(validateRedirectUrl(`${route}?next=/portal`)).toBe(DEFAULT_AUTHENTICATED_ROUTE);
    });

    it("with trailing path segment", () => {
      expect(validateRedirectUrl(`${route}/nested`)).toBe(DEFAULT_AUTHENTICATED_ROUTE);
    });
  });

  describe.each(TERMINAL_AUTH_ROUTES.filter((route) => route !== "/logout"))(
    "accepts terminal route %s as return-url",
    (route) => {
      it("returns the route unchanged", () => {
        expect(validateRedirectUrl(route)).toBe(route);
      });
    },
  );
});
