/**
 * Unit tests for cursor pagination helpers (colocated with their only caller in
 * components/data-table/cursor-pagination.tsx). The helpers are pure functions; the cursor
 * component itself is integration-tested via Playwright. Tests live here so a renaming or
 * inlining of the helpers stays a 1-step refactor.
 *
 * Priority: P2 (UI utility math). Failure mode is visual (wrong page count rendered).
 */
import { describe, expect, it } from "vitest";

import {
  canActivateCursorPageIndex,
  getCursorVirtualPageCount,
  getTrustedCursorTotalCount,
} from "@/components/data-table/cursor-pagination";

describe("getTrustedCursorTotalCount", () => {
  it("drops a total below the rows on screen (stale planner estimate)", () => {
    // Regression: reltuples = 0 after a reset made the RPC report total 0 while
    // the page rendered real rows, so the footer said "No results" under a full
    // table and the numbered rail computed 0 pages.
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
