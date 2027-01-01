import { useEffect, useState } from "react";

import { REPLACE_ENTRY, type UrlEntryOptions } from "@/lib/data-table/replace-entry";

interface ShownPage {
  page: number;
  onPageChange: (page: number, options?: UrlEntryOptions) => void;
}

export function useCursorPages(listKey: string, { page, onPageChange }: ShownPage) {
  const [cursorsOf, setCursorsOf] = useState<Record<string, string[]>>({});
  const cursors = cursorsOf[listKey] ?? [];
  const pageIndex = Math.min(page - 1, cursors.length);

  useEffect(() => {
    if (pageIndex !== page - 1) onPageChange(pageIndex + 1, REPLACE_ENTRY);
  }, [pageIndex, page, onPageChange]);

  return {
    cursor: cursors[pageIndex - 1] ?? null,
    pageIndex,
    goToPage: (wanted: number, nextCursor: string | null = null) => {
      if (wanted > pageIndex) {
        if (!nextCursor) return;
        setCursorsOf({ ...cursorsOf, [listKey]: cursors.toSpliced(pageIndex, 1, nextCursor) });
      }
      onPageChange(wanted + 1);
    },
  };
}
