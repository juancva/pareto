/**
 * Guard tests for the auth route taxonomy (RELOGIN vs TERMINAL).
 * P0 — the taxonomy feeds validateRedirectUrl(), a security boundary:
 * a re-login candidate accepted as return-url creates an infinite redirect
 * loop; a misclassified terminal route silently breaks post-auth navigation.
 */

import { describe, it, expect } from "vitest";
import { RELOGIN_AUTH_ROUTES, TERMINAL_AUTH_ROUTES, PUBLIC_AUTH_ROUTES } from "@/lib/auth/routes";
import { validateRedirectUrl, DEFAULT_AUTHENTICATED_ROUTE } from "@/lib/auth/redirect";

describe("auth route taxonomy", () => {
  it("RELOGIN_AUTH_ROUTES and TERMINAL_AUTH_ROUTES are disjoint", () => {
    const relogin = new Set<string>(RELOGIN_AUTH_ROUTES);
    const overlap = TERMINAL_AUTH_ROUTES.filter((r) => relogin.has(r));
    expect(overlap).toEqual([]);
  });

  it("PUBLIC_AUTH_ROUTES is exactly the union of both lists", () => {
    expect(PUBLIC_AUTH_ROUTES).toEqual([...RELOGIN_AUTH_ROUTES, ...TERMINAL_AUTH_ROUTES]);
  });
});

describe("validateRedirectUrl x taxonomy", () => {
  describe.each([...RELOGIN_AUTH_ROUTES])("rejects re-login route %s as return-url", (route) => {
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

  describe.each([...TERMINAL_AUTH_ROUTES])("accepts terminal route %s as return-url", (route) => {
    it("returns the route unchanged", () => {
      expect(validateRedirectUrl(route)).toBe(route);
    });
  });
});
