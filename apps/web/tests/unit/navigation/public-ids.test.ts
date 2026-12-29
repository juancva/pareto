// @vitest-environment node

import { describe, expect, it } from "vitest";

import { isOrganizationId, openOrganization, organizationRoot } from "@/lib/routes";

const PUBLIC_ID = "org_7YWHMfk9JZe1LMQ5";

describe("the public ID of an organization in an address", () => {
  it("is what a link writes and what the address opens", () => {
    const root = organizationRoot(PUBLIC_ID);
    expect(root).toBe(`/portal/o/${PUBLIC_ID}`);
    for (const address of [root, `${root}/organization`]) {
      expect(openOrganization(address)).toEqual({ root, publicId: PUBLIC_ID });
    }
    expect(openOrganization("/portal/account")).toBeNull();
  });

  it.each([
    ["the ID as it is", PUBLIC_ID, true],
    ["the ID of a user", "user_7YWHMfk9JZe1LMQ5", false],
    ["one character less", "org_7YWHMfk9JZe1LMQ", false],
    ["one character more", "org_7YWHMfk9JZe1LMQ55", false],
    ["an ambiguous character", "org_7YWHMfk9JZe1LMQ0", false],
    ["an uppercase type", "ORG_7YWHMfk9JZe1LMQ5", false],
    ["a line break at the end", "org_7YWHMfk9JZe1LMQ5\n", false],
    ["a UUID", "0b9f4f0e-7f0e-4c39-9a53-1f0a8c1f6a10", false],
  ])("reads %s only when it is exact", (_case, value, isRead) => {
    expect(isOrganizationId(value)).toBe(isRead);
  });
});
