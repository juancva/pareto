import { useState } from "react";

interface UrlPage {
  page: number;
  onPageChange: (page: number) => void;
}

export function useCursorPages(listKey: string, { page, onPageChange }: UrlPage) {
  const [cursorsOf, setCursorsOf] = useState<Record<string, string[]>>({});
  const cursors = cursorsOf[listKey] ?? [];
  const pageIndex = Math.min(page - 1, cursors.length);

  return {
    cursor: cursors[pageIndex - 1] ?? null,
    pageIndex,
    goToPage: (wanted: number, nextCursor: string | null = null) => {
      if (wanted > pageIndex) {
        if (!nextCursor) return;
        setCursorsOf({ ...cursorsOf, [listKey]: [...cursors.slice(0, pageIndex), nextCursor] });
      }
      onPageChange(wanted + 1);
    },
  };
}
