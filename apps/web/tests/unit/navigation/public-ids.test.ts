// @vitest-environment node

import { describe, expect, it } from "vitest";

import { formatPublicId, parsePublicId, toPublicIdOutput } from "@repo/utils";
import { toAdminAuditLogsParams } from "@/app/(app)/admin/audit-logs/search-params";
import { toAdminUsersParams } from "@/app/(app)/admin/users/search-params";
import { openOrganization, organizationRoot } from "@/lib/routes";

const id = "0b9f4f0e-7f0e-4c39-9a53-1f0a8c1f6a10";

describe("public IDs", () => {
  it("follows links written before and after the output changes, in both directions", () => {
    const prefixed = organizationRoot({ id }, "prefixed_uuid");
    const native = organizationRoot({ id }, "uuid");
    expect([prefixed, native]).toEqual([`/portal/o/org_${id}`, `/portal/o/${id}`]);
    for (const root of [prefixed, native]) {
      expect(openOrganization(`${root}/organization`)).toEqual({ root, selector: { id } });
      expect(openOrganization(root)).toEqual({ root, selector: { id } });
    }
    expect(openOrganization(`/portal/o/user_${id}/organization`)).toBeNull();
    expect(openOrganization("/portal/account")).toBeNull();
  });

  it("writes the ID the operator chose, and the native UUID when the alias is missing", () => {
    const alias = "user_123456789ABCDEFG";
    expect(formatPublicId("user", { id, publicId: alias }, "prefixed_uuid")).toBe(`user_${id}`);
    expect(formatPublicId("user", { id, publicId: alias }, "uuid")).toBe(id);
    expect(formatPublicId("user", { id, publicId: alias }, "compact")).toBe(alias);
    expect(formatPublicId("user", { id, publicId: null }, "compact")).toBe(id);
    expect(formatPublicId("user", { id }, "compact")).toBe(id);
    expect(() => formatPublicId("user", { id: id.toUpperCase() }, "uuid")).toThrow();
  });

  it.each([undefined, null, "", "UUID", 1, "short"])(
    "keeps the current output when the setting is %j",
    (setting) => expect(toPublicIdOutput(setting)).toBe("prefixed_uuid"),
  );

  it("decodes only the expected type or a canonical legacy UUID", () => {
    expect(parsePublicId("user", `user_${id}`)).toEqual({ id });
    expect(parsePublicId("user", id)).toEqual({ id });
    expect(parsePublicId("user", `org_${id}`)).toBeNull();
    expect(parsePublicId("user", `user_${id.toUpperCase()}`)).toBeNull();
    expect(parsePublicId("user", `user_${id}/`)).toBeNull();
  });

  it.each([
    ["the short ID of the type", "user_7YWHMfk9JZe1LMQ5", true],
    ["another type", "org_7YWHMfk9JZe1LMQ5", false],
    ["one character less", "user_7YWHMfk9JZe1LMQ", false],
    ["one character more", "user_7YWHMfk9JZe1LMQ55", false],
    ["an ambiguous character", "user_7YWHMfk9JZe1LMQ0", false],
    ["an uppercase type", "USER_7YWHMfk9JZe1LMQ5", false],
    ["a line break at the end", "user_7YWHMfk9JZe1LMQ5\n", false],
  ])("reads %s only when it is exact", (_case, value, isRead) => {
    expect(parsePublicId("user", value)).toEqual(isRead ? { publicId: value } : null);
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
