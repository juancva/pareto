/**
 * Cursor pagination has no total page count from the API. Use a **virtual** page count so the
 * numbered rail matches offset layout: `currentIndex + 1` pages known, plus one placeholder when
 * `hasMore` implies another page ahead. Parent UIs should only enable navigation to adjacent
 * indices (prev/next); farther chips are visual parity with offset ellipsis patterns.
 */
export function getCursorVirtualPageCount(pageIndex: number, hasMore: boolean): number {
  return pageIndex + 1 + (hasMore ? 1 : 0);
}

/**
 * Which numbered rail indices are reachable in one action for cursor pagination
 * (adjacent pages, optional jump to first when `onGoToFirst` is wired).
 */
export function canActivateCursorPageIndex(
  target: number,
  pageIndex: number,
  hasPrevious: boolean,
  hasNext: boolean,
  goToFirstEnabled: boolean,
): boolean {
  return (
    target === pageIndex ||
    (target === pageIndex - 1 && hasPrevious) ||
    (target === pageIndex + 1 && hasNext) ||
    (target === 0 && pageIndex > 0 && goToFirstEnabled)
  );
}

/**
 * Builds a 0-based page index sequence with gap markers for offset pagination UIs
 * (e.g. `1 … 4 5 6 … 20`). **`pageCount < 1`:** `[]`. **`pageCount === 1`:** `[0]` (single visible page chip).
 */
export function getOffsetPaginationItems(
  pageIndex: number,
  pageCount: number,
  siblingCount = 1,
): Array<number | "ellipsis"> {
  if (pageCount < 1) return [];
  if (pageCount === 1) return [0];

  const indices = new Set<number>();
  indices.add(0);

  indices.add(pageCount - 1);

  for (let d = -siblingCount; d <= siblingCount; d++) {
    const i = pageIndex + d;
    if (i >= 0 && i < pageCount) indices.add(i);
  }

  const sorted = [...indices].sort((a, b) => a - b);
  const out: Array<number | "ellipsis"> = [];
  let prev = -1;

  for (const p of sorted) {
    if (prev !== -1 && p - prev > 1) {
      out.push("ellipsis");
    }
    out.push(p);
    prev = p;
  }

  return out;
}
