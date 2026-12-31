"use client";

import { useState } from "react";

export function useSearchText() {
  const [{ text, changesFromOutside }, setSearch] = useState({ text: "", changesFromOutside: 0 });

  return {
    search: text,
    searchBoxKey: changesFromOutside,
    changeSearch: (next: string) => setSearch((current) => ({ ...current, text: next })),
    showSearch: (next: string) =>
      setSearch((current) => ({ text: next, changesFromOutside: current.changesFromOutside + 1 })),
    clearSearch: () =>
      setSearch((current) => ({ text: "", changesFromOutside: current.changesFromOutside + 1 })),
  };
}
