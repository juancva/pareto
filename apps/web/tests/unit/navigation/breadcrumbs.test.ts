/**
 * Unit tests for buildCrumbs() breadcrumb builder.
 *
 * @priority P2
 * @type Unit
 * @critical-path No
 * @runtime <1s
 * @dependencies none
 */

import { describe, it, expect } from "vitest";
import { buildCrumbs } from "@/lib/navigation/breadcrumbs";

describe("buildCrumbs", () => {
  it("returns empty array for root path", () => {
    expect(buildCrumbs("/")).toEqual([]);
  });

  it("returns empty array for empty string", () => {
    expect(buildCrumbs("")).toEqual([]);
  });

  it("omits the area root: portal/dashboard -> Dashboard only", () => {
    const crumbs = buildCrumbs("/portal/dashboard");
    expect(crumbs).toHaveLength(1);
    // "Portal" is dropped: the sidebar shell already conveys the area.
    expect(crumbs[0]).toEqual({ label: "Dashboard", href: "/portal/dashboard" });
  });

  it("omits the area root: portal/account -> Account only", () => {
    const crumbs = buildCrumbs("/portal/account");
    expect(crumbs).toHaveLength(1);
    expect(crumbs[0]).toEqual({ label: "Account", href: "/portal/account" });
  });

  it("omits the area root: admin/users -> Users only", () => {
    const crumbs = buildCrumbs("/admin/users");
    expect(crumbs).toHaveLength(1);
    expect(crumbs[0]).toEqual({ label: "Users", href: "/admin/users" });
  });

  it("omits the area root: admin/audit-logs -> Audit logs only", () => {
    const crumbs = buildCrumbs("/admin/audit-logs");
    expect(crumbs).toHaveLength(1);
    expect(crumbs[0]).toEqual({ label: "Audit logs", href: "/admin/audit-logs" });
  });

  it("omits the area root: admin/account -> Account only (area-relative account)", () => {
    const crumbs = buildCrumbs("/admin/account");
    expect(crumbs).toHaveLength(1);
    expect(crumbs[0]).toEqual({ label: "Account", href: "/admin/account" });
  });

  it("keeps the within-area trail for deep paths (3+ segments)", () => {
    const crumbs = buildCrumbs("/admin/users/123/sessions");
    expect(crumbs).toHaveLength(3);
    expect(crumbs[0]).toEqual({ label: "Users", href: "/admin/users" });
    expect(crumbs[1]).toEqual({ label: "123", href: "/admin/users/123" });
    expect(crumbs[2]).toEqual({ label: "sessions", href: "/admin/users/123/sessions" });
  });

  it("returns empty array when only the area root is present", () => {
    expect(buildCrumbs("/admin")).toEqual([]);
    expect(buildCrumbs("/portal")).toEqual([]);
  });

  it("falls back to raw segment string for unknown segments", () => {
    const crumbs = buildCrumbs("/portal/some-unknown-page");
    expect(crumbs).toHaveLength(1);
    expect(crumbs[0]).toEqual({
      label: "some-unknown-page",
      href: "/portal/some-unknown-page",
    });
  });

  it("breadcrumbs the legacy /account page (non-area root, visited directly)", () => {
    const crumbs = buildCrumbs("/account");
    expect(crumbs).toHaveLength(1);
    // /account is not a portal/admin root, so it is kept as its own crumb.
    expect(crumbs[0]).toEqual({ label: "Account", href: "/account" });
  });

  it("shows tab label in trail for /admin/account/profile", () => {
    const crumbs = buildCrumbs("/admin/account/profile");
    expect(crumbs).toHaveLength(2);
    expect(crumbs[0]).toEqual({ label: "Account", href: "/admin/account" });
    expect(crumbs[1]).toEqual({ label: "Profile", href: "/admin/account/profile" });
  });

  it("shows tab label in trail for /portal/account/security", () => {
    const crumbs = buildCrumbs("/portal/account/security");
    expect(crumbs).toHaveLength(2);
    expect(crumbs[0]).toEqual({ label: "Account", href: "/portal/account" });
    expect(crumbs[1]).toEqual({ label: "Security", href: "/portal/account/security" });
  });
});
