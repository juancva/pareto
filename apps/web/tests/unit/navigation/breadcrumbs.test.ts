// @vitest-environment node

import { describe, it, expect } from "vitest";
import { buildCrumbs } from "@/lib/navigation/breadcrumbs";

describe("buildCrumbs", () => {
  it.each(["/", "/admin", "/portal"])("shows nothing at the root %s", (root) => {
    expect(buildCrumbs(root)).toEqual([]);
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
