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
