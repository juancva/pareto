import { useState } from "react";

interface CursorPages {
  resetKey: string;
  cursors: string[];
}

export function useCursorPages(resetKey: string) {
  const firstPage: CursorPages = { resetKey, cursors: [] };
  const [stored, setStored] = useState(firstPage);
  const pages = stored.resetKey === resetKey ? stored : firstPage;
  if (pages !== stored) setStored(pages);

  const { cursors } = pages;

  return {
    cursor: cursors.at(-1) ?? null,
    pageIndex: cursors.length,
    goToPage: (pageIndex: number, nextCursor: string | null = null) => {
      if (pageIndex < cursors.length) {
        setStored({ resetKey, cursors: cursors.slice(0, pageIndex) });
      } else if (nextCursor) {
        setStored({ resetKey, cursors: [...cursors, nextCursor] });
      }
    },
  };
}
