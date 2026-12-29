// @vitest-environment node

import { describe, expect, it, vi } from "vitest";
import { resolveDestination } from "@/lib/auth/resolve-destination";

const withClaims = (getClaims: () => Promise<unknown>) => ({ auth: { getClaims } }) as never;
const withRole = (app_role?: string) =>
  withClaims(async () => ({ data: { claims: { app_role } }, error: null }));

describe("resolveDestination", () => {
  it.each([
    ["an admin", withRole("admin"), "/admin/dashboard"],
    ["a standard user", withRole("standard"), "/portal"],
    ["a token without a role", withRole(), "/portal"],
    ["no session", withClaims(async () => ({ data: null, error: null })), "/portal"],
  ])("sends %s to their home and reports nothing", async (_who, supabase, home) => {
    const report = vi.fn();
    expect(await resolveDestination(supabase, null, report)).toBe(home);
    expect(report).not.toHaveBeenCalled();
  });

  const outage = new Error("network");
  it.each([
    ["is refused", async () => ({ data: null, error: outage })],
    ["throws", () => Promise.reject(outage)],
  ])("falls back to the portal and reports once when the read %s", async (_how, getClaims) => {
    const report = vi.fn();
    expect(await resolveDestination(withClaims(getClaims), null, report)).toBe("/portal");
    expect(report).toHaveBeenCalledExactlyOnceWith(outage);
  });

  it.each(["/portal", "/portal/account"])(
    "respects %s when it was asked for, without reading the token",
    async (page) => {
      const getClaims = vi.fn();
      expect(await resolveDestination(withClaims(getClaims), page, vi.fn())).toBe(page);
      expect(getClaims).not.toHaveBeenCalled();
    },
  );
});
