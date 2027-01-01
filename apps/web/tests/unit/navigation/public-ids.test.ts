// @vitest-environment node

import { describe, expect, it } from "vitest";

import { isWorkspaceId, openWorkspace, workspaceRoot } from "@/lib/routes";

const PUBLIC_ID = "ws_7YWHMfk9JZe1LMQ5";

describe("the public ID of a workspace in an address", () => {
  it("is what a link writes and what the address opens", () => {
    const root = workspaceRoot(PUBLIC_ID);
    expect(root).toBe(`/portal/w/${PUBLIC_ID}`);
    for (const address of [root, `${root}/workspace`]) {
      expect(openWorkspace(address)).toEqual({ root, publicId: PUBLIC_ID });
    }
    expect(openWorkspace("/portal/account")).toBeNull();
  });

  it.each([
    ["the ID as it is", PUBLIC_ID, true],
    ["the ID of a user", "user_7YWHMfk9JZe1LMQ5", false],
    ["one character less", "ws_7YWHMfk9JZe1LMQ", false],
    ["one character more", "ws_7YWHMfk9JZe1LMQ55", false],
    ["an ambiguous character", "ws_7YWHMfk9JZe1LMQ0", false],
    ["an uppercase type", "WS_7YWHMfk9JZe1LMQ5", false],
    ["a line break at the end", "ws_7YWHMfk9JZe1LMQ5\n", false],
    ["a UUID", "0b9f4f0e-7f0e-4c39-9a53-1f0a8c1f6a10", false],
  ])("reads %s only when it is exact", (_case, value, isRead) => {
    expect(isWorkspaceId(value)).toBe(isRead);
  });
});
