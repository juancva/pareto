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
} from "@/components/data-table/cursor-pagination";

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
