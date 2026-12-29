import { useState } from "react";

interface CursorPages {
  resetKey: string;
  cursors: string[];
}

export function useCursorPages(resetKey: string) {
  const [stored, setStored] = useState<CursorPages>({ resetKey, cursors: [] });
  const pages = stored.resetKey === resetKey ? stored : { resetKey, cursors: [] };
  if (pages !== stored) setStored(pages);

  const { cursors } = pages;

  return {
    cursor: cursors.at(-1) ?? null,
    depth: cursors.length,
    goToNext: (nextCursor: string | null) => {
      if (nextCursor) setStored({ resetKey, cursors: [...cursors, nextCursor] });
    },
    goToPrevious: () => setStored({ ...pages, cursors: cursors.slice(0, -1) }),
    goToFirst: () => setStored({ resetKey, cursors: [] }),
  };
}
