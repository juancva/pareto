// @vitest-environment node

import { describe, expect, it } from "vitest";

import { formatPublicId, parsePublicId } from "@repo/utils";
import { toAdminAuditLogsParams } from "@/app/(app)/admin/audit-logs/search-params";
import { toAdminUsersParams } from "@/app/(app)/admin/users/search-params";
import { openOrganizationRoot, organizationPage, organizationRoot } from "@/lib/routes";

const id = "0b9f4f0e-7f0e-4c39-9a53-1f0a8c1f6a10";

describe("public IDs", () => {
  it("emits a canonical organization route and accepts old links", () => {
    const root = `/portal/o/org_${id}`;
    expect(organizationPage(id)).toBe(`${root}/organization`);
    expect(openOrganizationRoot(`/portal/o/${id}/organization`)).toBe(root);
    expect(openOrganizationRoot(`${root}/organization`)).toBe(root);
    expect(openOrganizationRoot(`/portal/o/user_${id}/organization`)).toBeNull();
    expect(organizationRoot(id)).toBe(root);
  });

  it("decodes only the expected type or a canonical legacy UUID", () => {
    expect(formatPublicId("user", id)).toBe(`user_${id}`);
    expect(parsePublicId("user", `user_${id}`)).toBe(id);
    expect(parsePublicId("user", id)).toBe(id);
    expect(parsePublicId("user", `org_${id}`)).toBeNull();
    expect(parsePublicId("user", `user_${id.toUpperCase()}`)).toBeNull();
    expect(parsePublicId("user", `user_${id}/`)).toBeNull();
  });

  it.each([id, `user_${id}`])("finds the same admin user from selector %s", (search) => {
    expect(
      toAdminUsersParams({
        search,
        role: null,
        status: null,
        page: 1,
        "page-size": 10,
        "sort-by": "created_at",
        "sort-dir": "desc",
      }).search,
    ).toBe(id);
  });

  it("sends only known user UUIDs to the audit actor filter", () => {
    const filters = {
      search: null,
      "page-size": 20,
      action: null,
      "entity-type": null,
      "date-from": null,
      "date-to": null,
    };
    expect(toAdminAuditLogsParams({ ...filters, "user-id": id })?.userId).toBe(id);
    expect(toAdminAuditLogsParams({ ...filters, "user-id": `user_${id}` })?.userId).toBe(id);
    expect(toAdminAuditLogsParams({ ...filters, "user-id": `org_${id}` })).toBeNull();
    expect(toAdminAuditLogsParams({ ...filters, "user-id": null })).toMatchObject({ userId: null });
  });
});
