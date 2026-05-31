/**
 * Unit tests for useNavMenuItems() — user menu item list and section structure.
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

import { useNavMenuItems } from "@/lib/hooks/use-nav-menu-items";

function menuItems(pathname: string, role: "admin" | "standard") {
  mockUsePathname.mockReturnValue(pathname);
  return renderHook(() => useNavMenuItems(role)).result.current;
}

describe("useNavMenuItems section structure", () => {
  beforeEach(() => vi.clearAllMocks());

  it("always returns exactly 2 sections for any role and route", () => {
    expect(menuItems("/admin/users", "admin")).toHaveLength(2);
    expect(menuItems("/portal/dashboard", "admin")).toHaveLength(2);
    expect(menuItems("/", "admin")).toHaveLength(2);
    expect(menuItems("/portal/dashboard", "standard")).toHaveLength(2);
    expect(menuItems("/", "standard")).toHaveLength(2);
  });

  it("section[1] is always [Log out] with danger flag", () => {
    const sections = menuItems("/", "standard");
    expect(sections[1]).toHaveLength(1);
    expect(sections[1][0].key).toBe("logout");
    expect(sections[1][0].danger).toBe(true);
  });

  it("Account is always the last item in section[0]", () => {
    // admin neutral — section[0] = [Admin Portal, Account] (no Portal: standard-only)
    const adminNeutral = menuItems("/", "admin");
    expect(adminNeutral[0].at(-1)?.key).toBe("account");

    // standard in portal — section[0] = [Account] only
    const standardPortal = menuItems("/portal/dashboard", "standard");
    expect(standardPortal[0].at(-1)?.key).toBe("account");
  });

  it("admin in admin area: section[0] has only [Account] — no Admin Portal (already there), no Portal (standard-only)", () => {
    const sections = menuItems("/admin/users", "admin");
    const keys = sections[0].map((i) => i.key);
    expect(keys).toEqual(["account"]);
  });

  it("admin in portal: section[0] has [Admin Portal, Account] — no Portal (already there)", () => {
    const sections = menuItems("/portal/dashboard", "admin");
    const keys = sections[0].map((i) => i.key);
    expect(keys).toEqual(["admin-portal", "account"]);
  });

  it("admin on neutral page (marketing): section[0] has [Admin Portal, Account] — Portal is standard-only", () => {
    const sections = menuItems("/legal/terms", "admin");
    const keys = sections[0].map((i) => i.key);
    expect(keys).toEqual(["admin-portal", "account"]);
  });

  it("standard user in portal: section[0] has only [Account] — no switchers", () => {
    const sections = menuItems("/portal/dashboard", "standard");
    const keys = sections[0].map((i) => i.key);
    expect(keys).toEqual(["account"]);
  });

  it("standard user on neutral page: section[0] has [Portal, Account]", () => {
    const sections = menuItems("/", "standard");
    const keys = sections[0].map((i) => i.key);
    expect(keys).toEqual(["portal", "account"]);
  });
});
