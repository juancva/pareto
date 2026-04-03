import { describe, expect, it } from "vitest";

import { getOffsetPaginationItems } from "@/lib/data-table/pagination-pages";

describe("getOffsetPaginationItems", () => {
  it("returns [] when pageCount is 0", () => {
    expect(getOffsetPaginationItems(0, 0)).toEqual([]);
  });

  it("returns single index when pageCount is 1", () => {
    expect(getOffsetPaginationItems(0, 1)).toEqual([0]);
  });

  it("returns contiguous indices without ellipsis for small page counts", () => {
    expect(getOffsetPaginationItems(0, 3)).toEqual([0, 1, 2]);
    expect(getOffsetPaginationItems(2, 5)).toEqual([0, 1, 2, 3, 4]);
  });

  it("inserts ellipsis between first block and last when needed", () => {
    expect(getOffsetPaginationItems(0, 10)).toEqual([0, 1, "ellipsis", 9]);
    expect(getOffsetPaginationItems(9, 10)).toEqual([0, "ellipsis", 8, 9]);
  });

  it("uses custom siblingCount", () => {
    expect(getOffsetPaginationItems(5, 20, 0)).toEqual([0, "ellipsis", 5, "ellipsis", 19]);
  });
});
