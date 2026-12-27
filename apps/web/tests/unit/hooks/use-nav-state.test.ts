import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook } from "@testing-library/react";

const mockUsePathname = vi.fn<() => string>();
vi.mock("next/navigation", () => ({
  usePathname: () => mockUsePathname(),
}));

import { useNavState } from "@/lib/hooks/use-nav-state";
import { ADMIN_ROUTES, PORTAL_ROUTES, DEFAULT_ACCOUNT_TAB } from "@/lib/routes";

function navState(pathname: string, role: "admin" | "standard") {
  mockUsePathname.mockReturnValue(pathname);
  return renderHook(() => useNavState(role)).result.current;
}

describe("useNavState area resolution", () => {
  beforeEach(() => vi.clearAllMocks());

  it("admin in the admin area resolves to admin twins", () => {
    const s = navState("/admin/users", "admin");
    expect(s.accountUrl).toBe(`${ADMIN_ROUTES.account}/${DEFAULT_ACCOUNT_TAB}`);
    expect(s.dashboardUrl).toBe(ADMIN_ROUTES.dashboard);
    expect(s.isOnAdmin).toBe(true);
  });

  it("admin in the portal area stays in the portal (current area wins over role)", () => {
    const s = navState("/portal", "admin");
    expect(s.accountUrl).toBe(`${PORTAL_ROUTES.account}/${DEFAULT_ACCOUNT_TAB}`);
    expect(s.dashboardUrl).toBe(PORTAL_ROUTES.home);
  });

  it("admin on a neutral page falls back to the admin home area by role", () => {
    const s = navState("/", "admin");
    expect(s.accountUrl).toBe(`${ADMIN_ROUTES.account}/${DEFAULT_ACCOUNT_TAB}`);
    expect(s.dashboardUrl).toBe(ADMIN_ROUTES.dashboard);
  });

  it("admin on a neutral page sees only the Admin Portal link (Portal is standard-only)", () => {
    const s = navState("/legal/terms", "admin");
    expect(s.showAdminLink).toBe(true);
    expect(s.showPortalLink).toBe(false);
  });

  it("standard user always resolves to the portal twins (with default tab)", () => {
    const expected = `${PORTAL_ROUTES.account}/${DEFAULT_ACCOUNT_TAB}`;
    expect(navState("/portal", "standard").accountUrl).toBe(expected);
    expect(navState("/", "standard").accountUrl).toBe(expected);
    expect(navState("/legal/privacy", "standard").accountUrl).toBe(expected);
  });

  it("standard user on a neutral page sees the Portal link (enter the app) but never Admin", () => {
    const s = navState("/", "standard");
    expect(s.showAdminLink).toBe(false);
    expect(s.showPortalLink).toBe(true);
  });

  it("standard user inside the portal sees no switcher links (already there)", () => {
    const s = navState("/portal", "standard");
    expect(s.showAdminLink).toBe(false);
    expect(s.showPortalLink).toBe(false);
  });

  it("keeps the Dashboard link inside the organization that is open", () => {
    const open = "/portal/o/org_0b9f4f0e-7f0e-4c39-9a53-1f0a8c1f6a10";
    expect(navState(open, "standard").dashboardUrl).toBe(open);
    expect(navState(`${open}/anything`, "standard").dashboardUrl).toBe(open);
    expect(navState("/portal/account/profile", "standard").dashboardUrl).toBe(PORTAL_ROUTES.home);
    expect(navState("/portal/o/not-an-id", "standard").dashboardUrl).toBe(PORTAL_ROUTES.home);
  });

  it("admin inside the admin area sees no switcher links (Portal is standard-only, already in admin)", () => {
    const s = navState("/admin/users", "admin");
    expect(s.showPortalLink).toBe(false);
    expect(s.showAdminLink).toBe(false);
  });
});
