// @vitest-environment node

import { describe, expect, it } from "vitest";

import {
  canActivateCursorPageIndex,
  getCursorVirtualPageCount,
  getTrustedCursorTotalCount,
} from "@/components/data-table/cursor-pagination";

describe("getTrustedCursorTotalCount", () => {
  it("drops a total below the rows on screen (stale planner estimate)", () => {
    expect(getTrustedCursorTotalCount(10, 0)).toBeUndefined();
    expect(getTrustedCursorTotalCount(10, 7)).toBeUndefined();
  });

  it("keeps a total consistent with the rendered rows", () => {
    expect(getTrustedCursorTotalCount(10, 10)).toBe(10);
    expect(getTrustedCursorTotalCount(10, 42)).toBe(42);
    expect(getTrustedCursorTotalCount(0, 0)).toBe(0);
  });

  it("passes through when either side is unknown", () => {
    expect(getTrustedCursorTotalCount(undefined, 42)).toBe(42);
    expect(getTrustedCursorTotalCount(10, undefined)).toBeUndefined();
  });
});

describe("getCursorVirtualPageCount", () => {
  it("counts current slice plus optional next slot when hasMore", () => {
    expect(getCursorVirtualPageCount(0, false)).toBe(1);
    expect(getCursorVirtualPageCount(0, true)).toBe(2);
    expect(getCursorVirtualPageCount(3, false)).toBe(4);
    expect(getCursorVirtualPageCount(3, true)).toBe(5);
  });
});

describe("canActivateCursorPageIndex", () => {
  it("allows the first, the previous, the current and the next page", () => {
    const reachable = [0, 1, 2, 3, 4, 5].filter((page) =>
      canActivateCursorPageIndex(page, 3, true),
    );
    expect(reachable).toEqual([0, 2, 3, 4]);
  });

  it("does not allow the next page before its cursor is known", () => {
    expect(canActivateCursorPageIndex(4, 3, false)).toBe(false);
  });
});
