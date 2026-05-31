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
import { PORTAL_ROUTES, ADMIN_ROUTES } from "@/lib/routes";

describe("buildCrumbs", () => {
  it("returns empty array for root path", () => {
    expect(buildCrumbs("/")).toEqual([]);
  });

  it("returns empty array for empty string", () => {
    expect(buildCrumbs("")).toEqual([]);
  });

  it("builds portal/dashboard crumbs correctly", () => {
    const crumbs = buildCrumbs("/portal/dashboard");
    expect(crumbs).toHaveLength(2);
    // Root "Portal" crumb links to the portal dashboard (its real root), not marketing home.
    expect(crumbs[0]).toEqual({ label: "Portal", href: PORTAL_ROUTES.dashboard });
    expect(crumbs[1]).toEqual({ label: "Dashboard", href: "/portal/dashboard" });
  });

  it("builds portal/profile crumbs correctly", () => {
    const crumbs = buildCrumbs("/portal/profile");
    expect(crumbs).toHaveLength(2);
    expect(crumbs[0]).toEqual({ label: "Portal", href: PORTAL_ROUTES.dashboard });
    expect(crumbs[1]).toEqual({ label: "Profile", href: "/portal/profile" });
  });

  it("builds admin/users crumbs correctly", () => {
    const crumbs = buildCrumbs("/admin/users");
    expect(crumbs).toHaveLength(2);
    expect(crumbs[0]).toEqual({ label: "Admin", href: ADMIN_ROUTES.dashboard });
    expect(crumbs[1]).toEqual({ label: "Users", href: "/admin/users" });
  });

  it("builds admin/audit-logs crumbs correctly", () => {
    const crumbs = buildCrumbs("/admin/audit-logs");
    expect(crumbs).toHaveLength(2);
    expect(crumbs[0]).toEqual({ label: "Admin", href: ADMIN_ROUTES.dashboard });
    expect(crumbs[1]).toEqual({ label: "Audit logs", href: "/admin/audit-logs" });
  });

  it("builds admin/profile crumbs correctly (area-relative profile)", () => {
    const crumbs = buildCrumbs("/admin/profile");
    expect(crumbs).toHaveLength(2);
    expect(crumbs[0]).toEqual({ label: "Admin", href: ADMIN_ROUTES.dashboard });
    expect(crumbs[1]).toEqual({ label: "Profile", href: "/admin/profile" });
  });

  it("falls back to raw segment string for unknown segments", () => {
    const crumbs = buildCrumbs("/portal/some-unknown-page");
    expect(crumbs[1]).toEqual({
      label: "some-unknown-page",
      href: "/portal/some-unknown-page",
    });
  });

  it("portal/account still breadcrumbs correctly (dead page visited directly)", () => {
    const crumbs = buildCrumbs("/account");
    expect(crumbs).toHaveLength(1);
    // /account is not a portal/admin root, so its href is its own full path.
    expect(crumbs[0]).toEqual({ label: "Account", href: "/account" });
  });
});
