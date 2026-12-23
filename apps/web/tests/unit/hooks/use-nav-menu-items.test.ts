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

  it("section[1] is always [Log out] with danger flag", () => {
    const sections = menuItems("/", "standard");
    expect(sections[1]).toHaveLength(1);
    expect(sections[1]?.[0]?.key).toBe("logout");
    expect(sections[1]?.[0]?.danger).toBe(true);
  });

  it("admin in portal: section[0] has [Admin Portal, Account] — no Portal (already there)", () => {
    const sections = menuItems("/portal/dashboard", "admin");
    const keys = sections[0]?.map((i) => i.key);
    expect(keys).toEqual(["admin-portal", "account"]);
  });

  it("standard user in portal: section[0] has only [Account] — no switchers", () => {
    const sections = menuItems("/portal/dashboard", "standard");
    const keys = sections[0]?.map((i) => i.key);
    expect(keys).toEqual(["account"]);
  });

  it("standard user on neutral page: section[0] has [Portal, Account]", () => {
    const sections = menuItems("/", "standard");
    const keys = sections[0]?.map((i) => i.key);
    expect(keys).toEqual(["portal", "account"]);
  });
});
