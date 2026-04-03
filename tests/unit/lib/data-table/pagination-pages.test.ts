import { describe, expect, it } from "vitest";

import {
  canActivateCursorPageIndex,
  getCursorVirtualPageCount,
  getOffsetPaginationItems,
} from "@/lib/data-table/pagination-pages";

describe("getCursorVirtualPageCount", () => {
  it("counts current slice plus optional next slot when hasMore", () => {
    expect(getCursorVirtualPageCount(0, false)).toBe(1);
    expect(getCursorVirtualPageCount(0, true)).toBe(2);
    expect(getCursorVirtualPageCount(3, false)).toBe(4);
    expect(getCursorVirtualPageCount(3, true)).toBe(5);
  });
});

describe("canActivateCursorPageIndex", () => {
  it("allows current, adjacent prev/next, and first when go-to-first enabled", () => {
    expect(canActivateCursorPageIndex(2, 2, true, true, true)).toBe(true);
    expect(canActivateCursorPageIndex(1, 2, true, true, true)).toBe(true);
    expect(canActivateCursorPageIndex(3, 2, true, true, true)).toBe(true);
    expect(canActivateCursorPageIndex(0, 2, true, true, true)).toBe(true);
  });

  it("does not allow first-page jump when go-to-first disabled", () => {
    expect(canActivateCursorPageIndex(0, 2, true, true, false)).toBe(false);
  });

  it("does not allow non-adjacent indices except first when enabled", () => {
    expect(canActivateCursorPageIndex(0, 3, true, true, true)).toBe(true);
    expect(canActivateCursorPageIndex(1, 3, true, true, true)).toBe(false);
  });
});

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
