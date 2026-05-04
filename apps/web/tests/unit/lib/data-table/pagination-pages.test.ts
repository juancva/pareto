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

  it("always shows last page, with leading ellipsis when far from start", () => {
    // Implementation always anchors first + last; siblings around current.
    expect(getOffsetPaginationItems(0, 10)).toEqual([0, 1, "ellipsis", 9]);
    expect(getOffsetPaginationItems(9, 10)).toEqual([0, "ellipsis", 8, 9]);
  });

  it("shows compact rail in middle of large set", () => {
    // Anchors first + last + ellipsis on each side of the sibling band.
    expect(getOffsetPaginationItems(7, 20)).toEqual([0, "ellipsis", 6, 7, 8, "ellipsis", 19]);
  });

  it("shows last page when near end of large set", () => {
    expect(getOffsetPaginationItems(17, 20)).toEqual([0, "ellipsis", 16, 17, 18, 19]);
  });

  it("cursor virtual pages always include last placeholder", () => {
    // virtualPageCount for cursor at page 3 with hasMore=true is 5
    expect(getOffsetPaginationItems(3, 5)).toEqual([0, "ellipsis", 2, 3, 4]);
  });

  it("uses custom siblingCount", () => {
    // siblingCount=0: anchors first + last + only the current page in the middle.
    expect(getOffsetPaginationItems(5, 20, 0)).toEqual([0, "ellipsis", 5, "ellipsis", 19]);
  });
});
