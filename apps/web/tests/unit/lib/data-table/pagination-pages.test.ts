// @vitest-environment node

import { describe, expect, it } from "vitest";

import { getOffsetPaginationItems } from "@/lib/data-table/pagination-pages";

describe("getOffsetPaginationItems", () => {
  it("returns contiguous indices without ellipsis for small page counts", () => {
    expect(getOffsetPaginationItems(0, 3)).toEqual([0, 1, 2]);
    expect(getOffsetPaginationItems(2, 5)).toEqual([0, 1, 2, 3, 4]);
  });

  it("always shows last page, with leading ellipsis when far from start", () => {
    expect(getOffsetPaginationItems(0, 10)).toEqual([0, 1, "ellipsis", 9]);
    expect(getOffsetPaginationItems(9, 10)).toEqual([0, "ellipsis", 8, 9]);
  });

  it("shows compact rail in middle of large set", () => {
    expect(getOffsetPaginationItems(7, 20)).toEqual([0, "ellipsis", 6, 7, 8, "ellipsis", 19]);
  });
});
