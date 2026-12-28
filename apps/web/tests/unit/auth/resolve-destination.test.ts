// @vitest-environment node

import { describe, expect, it, vi } from "vitest";
import { ADMIN_ROUTES, PORTAL_ROUTES } from "@/lib/routes";
import { DEFAULT_AUTHENTICATED_ROUTE } from "@/lib/auth/redirect";
import { resolveDestination } from "@/lib/auth/resolve-destination";

const withClaims = (getClaims: () => Promise<unknown>) => ({ auth: { getClaims } }) as never;
const withRole = (app_role?: string) =>
  withClaims(async () => ({ data: { claims: { app_role } }, error: null }));

describe("resolveDestination", () => {
  it.each([
    ["an admin", withRole("admin"), ADMIN_ROUTES.dashboard],
    ["a standard user", withRole("standard"), DEFAULT_AUTHENTICATED_ROUTE],
    ["a token without a role", withRole(), DEFAULT_AUTHENTICATED_ROUTE],
    ["no session", withClaims(async () => ({ data: null })), DEFAULT_AUTHENTICATED_ROUTE],
    [
      "a token that cannot be read",
      withClaims(() => Promise.reject(new Error("network"))),
      DEFAULT_AUTHENTICATED_ROUTE,
    ],
  ])("sends %s to their home", async (_who, supabase, home) => {
    expect(await resolveDestination(supabase, DEFAULT_AUTHENTICATED_ROUTE)).toBe(home);
  });

  it("respects the page asked for, without reading the token", async () => {
    const getClaims = vi.fn();
    const destination = await resolveDestination(withClaims(getClaims), PORTAL_ROUTES.account);
    expect(destination).toBe(PORTAL_ROUTES.account);
    expect(getClaims).not.toHaveBeenCalled();
  });
});
