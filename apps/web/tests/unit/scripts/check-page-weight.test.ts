// @vitest-environment node
import { randomBytes } from "node:crypto";
import { expect, it } from "vitest";

import { limitOf, weighPages } from "../../../../../scripts/check-page-weight.mjs";

it("adds the compressed files that each page loads first, the heaviest page first", () => {
  const files: Record<string, Buffer> = {
    "shared.js": Buffer.alloc(500 * 1024, "a"),
    "editor.js": randomBytes(100 * 1024),
  };

  expect(
    weighPages(
      [
        { route: "/login", firstLoadChunkPaths: ["shared.js"] },
        { route: "/admin/emails/[key]", firstLoadChunkPaths: ["shared.js", "editor.js"] },
      ],
      (file: string) => files[file],
    ),
  ).toEqual([
    { route: "/admin/emails/[key]", kb: 101 },
    { route: "/login", kb: 1 },
  ]);
});

it("rejects a build that lists a page without files, because it would weigh nothing", () => {
  expect(() =>
    weighPages([{ route: "/login", firstLoadChunkPaths: [] }], () => Buffer.alloc(0)),
  ).toThrow("/login");
});

it("gives a first visit, with nothing cached yet, less than a page behind a session", () => {
  expect(limitOf("/login")).toBe(350);
  expect(limitOf("/")).toBe(350);
  expect(limitOf("/admin/emails/[key]")).toBe(450);
  expect(limitOf("/portal/o/[organizationId]")).toBe(450);
  expect(limitOf("/[...not-found]")).toBe(450);
});
