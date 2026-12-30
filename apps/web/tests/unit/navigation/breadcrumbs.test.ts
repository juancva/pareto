// @vitest-environment node

import { describe, it, expect } from "vitest";
import { buildCrumbs } from "@/lib/navigation/breadcrumbs";

describe("buildCrumbs", () => {
  it("returns empty array for root path", () => {
    expect(buildCrumbs("/")).toEqual([]);
  });

  it("returns empty array for empty string", () => {
    expect(buildCrumbs("")).toEqual([]);
  });

  it("calls the root of an organization its Dashboard, and never shows the id", () => {
    const root = "/portal/o/org_7YWHMfk9JZe1LMQ5";
    expect(buildCrumbs(root)).toEqual([{ label: "Dashboard", href: root }]);
    expect(buildCrumbs(`${root}/organization`)).toEqual([
      { label: "Organization", href: `${root}/organization` },
    ]);
  });

  it.each([
    ["/portal/account", "Account"],
    ["/admin/users", "Users"],
    ["/admin/audit-logs", "Audit logs"],
    ["/admin/account", "Account"],
    ["/portal/some-unknown-page", "some-unknown-page"],
  ])("leaves the area root out of %s and shows only %s", (href, label) => {
    expect(buildCrumbs(href)).toEqual([{ label, href }]);
  });

  it("keeps the within-area trail for deep paths (3+ segments)", () => {
    const crumbs = buildCrumbs("/admin/users/123/sessions");
    expect(crumbs).toHaveLength(3);
    expect(crumbs[0]).toEqual({ label: "Users", href: "/admin/users" });
    expect(crumbs[1]).toEqual({ label: "123", href: "/admin/users/123" });
    expect(crumbs[2]).toEqual({ label: "sessions", href: "/admin/users/123/sessions" });
  });

  it("calls an email by its name", () => {
    expect(buildCrumbs("/admin/emails/reset_password")).toEqual([
      { label: "Emails", href: "/admin/emails" },
      { label: "Reset password", href: "/admin/emails/reset_password" },
    ]);
  });

  it("returns empty array when only the area root is present", () => {
    expect(buildCrumbs("/admin")).toEqual([]);
    expect(buildCrumbs("/portal")).toEqual([]);
  });

  it.each([
    ["/admin/account", "Account", "profile", "Profile"],
    ["/portal/account", "Account", "security", "Security"],
    ["/admin/settings", "Settings", "legal", "Legal"],
  ])("shows after %s (%s) its tab %s as %s", (page, pageLabel, tab, tabLabel) => {
    expect(buildCrumbs(`${page}/${tab}`)).toEqual([
      { label: pageLabel, href: page },
      { label: tabLabel, href: `${page}/${tab}` },
    ]);
  });
});
