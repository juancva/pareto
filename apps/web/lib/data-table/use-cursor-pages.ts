import { useState } from "react";

interface CursorPages {
  resetKey: string;
  cursors: string[];
  countedTotal: number | undefined;
}

interface ReachedPage {
  nextCursor: string | null;
  totalCount?: number;
}

const LAST_PAGE: ReachedPage = { nextCursor: null };

export function useCursorPages(resetKey: string) {
  const firstPage: CursorPages = { resetKey, cursors: [], countedTotal: undefined };
  const [stored, setStored] = useState(firstPage);
  const pages = stored.resetKey === resetKey ? stored : firstPage;
  if (pages !== stored) setStored(pages);

  const { cursors, countedTotal } = pages;

  return {
    cursor: cursors.at(-1) ?? null,
    pageIndex: cursors.length,
    countedTotal,
    goToPage: (pageIndex: number, { nextCursor, totalCount }: ReachedPage = LAST_PAGE) => {
      if (pageIndex < cursors.length) {
        setStored({ ...pages, cursors: cursors.slice(0, pageIndex) });
      } else if (nextCursor) {
        setStored({
          resetKey,
          cursors: [...cursors, nextCursor],
          countedTotal: totalCount ?? countedTotal,
        });
      }
    },
  };
}
