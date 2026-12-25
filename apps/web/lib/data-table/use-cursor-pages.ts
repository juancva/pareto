import { useState } from "react";

interface CursorPages {
  resetKey: string;
  cursors: string[];
  totalCount?: number;
}

interface LoadedPage {
  nextCursor: string | null;
  totalCount: number | undefined;
}

export function useCursorPages(resetKey: string) {
  const [stored, setStored] = useState<CursorPages>({ resetKey, cursors: [] });
  const pages = stored.resetKey === resetKey ? stored : { resetKey, cursors: [] };
  if (pages !== stored) setStored(pages);

  const { cursors, totalCount } = pages;

  return {
    cursor: cursors.at(-1) ?? null,
    depth: cursors.length,
    totalCount,
    goToNext: (loaded: LoadedPage) => {
      if (!loaded.nextCursor) return;
      setStored({
        resetKey,
        cursors: [...cursors, loaded.nextCursor],
        totalCount: loaded.totalCount ?? totalCount,
      });
    },
    goToPrevious: () => setStored({ ...pages, cursors: cursors.slice(0, -1) }),
    goToFirst: () => setStored({ resetKey, cursors: [] }),
  };
}
