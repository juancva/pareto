/**
 * Unit tests for useNavState() area resolution.
 *
 * @priority P1
 * @type Unit
 * @critical-path No
 * @runtime <1s
 * @dependencies next/navigation (mocked)
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook } from "@testing-library/react";

const mockUsePathname = vi.fn<() => string>();
vi.mock("next/navigation", () => ({
  usePathname: () => mockUsePathname(),
}));

import { useNavState } from "@/lib/hooks/use-nav-state";
import { ADMIN_ROUTES, PORTAL_ROUTES } from "@/lib/routes";

function navState(pathname: string, role: "admin" | "standard") {
  mockUsePathname.mockReturnValue(pathname);
  return renderHook(() => useNavState(role)).result.current;
}

describe("useNavState area resolution", () => {
  beforeEach(() => vi.clearAllMocks());

  it("admin in the admin area resolves to admin twins", () => {
    const s = navState("/admin/users", "admin");
    expect(s.profileUrl).toBe(ADMIN_ROUTES.profile);
    expect(s.dashboardUrl).toBe(ADMIN_ROUTES.dashboard);
    expect(s.isOnAdmin).toBe(true);
  });

  it("admin in the portal area stays in the portal (current area wins over role)", () => {
    const s = navState("/portal/dashboard", "admin");
    expect(s.profileUrl).toBe(PORTAL_ROUTES.profile);
    expect(s.dashboardUrl).toBe(PORTAL_ROUTES.dashboard);
  });

  it("admin on a neutral page falls back to the admin home area by role", () => {
    const s = navState("/", "admin");
    expect(s.profileUrl).toBe(ADMIN_ROUTES.profile);
    expect(s.dashboardUrl).toBe(ADMIN_ROUTES.dashboard);
  });

  it("admin on a neutral page sees both switcher links", () => {
    const s = navState("/legal/terms", "admin");
    expect(s.showAdminLink).toBe(true);
    expect(s.showPortalLink).toBe(true);
  });

  it("standard user always resolves to the portal twins", () => {
    expect(navState("/portal/dashboard", "standard").profileUrl).toBe(PORTAL_ROUTES.profile);
    expect(navState("/", "standard").profileUrl).toBe(PORTAL_ROUTES.profile);
    expect(navState("/legal/privacy", "standard").profileUrl).toBe(PORTAL_ROUTES.profile);
  });

  it("standard user never sees the switcher links", () => {
    const s = navState("/", "standard");
    expect(s.showAdminLink).toBe(false);
    expect(s.showPortalLink).toBe(false);
  });
});
