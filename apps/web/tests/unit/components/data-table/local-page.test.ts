import { expect, it } from "vitest";

import { localPage } from "@/lib/data-table/local-page";

const ROWS = ["a", "b", "c", "d", "e"];

it.each([
  ["the first page", 0, ["a", "b"]],
  ["the last page, which is not full", 2, ["e"]],
  ["the last page when the address asks for one that does not exist", 9, ["e"]],
])("shows %s", (_page, asked, data) => {
  expect(localPage(ROWS, { pageIndex: asked, pageSize: 2 })).toEqual({
    data,
    pageCount: 3,
    totalCount: 5,
    pagination: { pageIndex: asked, pageSize: 2 },
  });
});

it("has no pages without rows", () => {
  expect(localPage([], { pageIndex: 3, pageSize: 2 })).toMatchObject({
    pageCount: 0,
    data: [],
  });
});
