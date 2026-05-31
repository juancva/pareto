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
import { MARKETING_LOGO } from "@/lib/marketing/site-config";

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
    expect(crumbs[0]).toEqual({ label: "Portal", href: MARKETING_LOGO.url });
    expect(crumbs[1]).toEqual({ label: "Dashboard", href: "/portal/dashboard" });
  });

  it("builds portal/profile crumbs correctly", () => {
    const crumbs = buildCrumbs("/portal/profile");
    expect(crumbs).toHaveLength(2);
    expect(crumbs[0]).toEqual({ label: "Portal", href: MARKETING_LOGO.url });
    expect(crumbs[1]).toEqual({ label: "Profile", href: "/portal/profile" });
  });

  it("builds admin/users crumbs correctly", () => {
    const crumbs = buildCrumbs("/admin/users");
    expect(crumbs).toHaveLength(2);
    expect(crumbs[0]).toEqual({ label: "Admin", href: MARKETING_LOGO.url });
    expect(crumbs[1]).toEqual({ label: "Users", href: "/admin/users" });
  });

  it("builds admin/audit-logs crumbs correctly", () => {
    const crumbs = buildCrumbs("/admin/audit-logs");
    expect(crumbs).toHaveLength(2);
    expect(crumbs[0]).toEqual({ label: "Admin", href: MARKETING_LOGO.url });
    expect(crumbs[1]).toEqual({ label: "Audit logs", href: "/admin/audit-logs" });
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
    // /account is not a portal/admin root, so its href is the full path
    expect(crumbs[0]).toEqual({ label: "Account", href: "/account" });
  });

  it("non-app top-level paths do not use the marketing logo href", () => {
    const crumbs = buildCrumbs("/account");
    // /account is not portal or admin, so not redirected to MARKETING_LOGO.url
    expect(crumbs[0]?.href).not.toEqual(MARKETING_LOGO.url);
  });
});
