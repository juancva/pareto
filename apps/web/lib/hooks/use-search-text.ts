"use client";

import { useState } from "react";

export function useSearchText() {
  const [{ text, clears }, setSearch] = useState({ text: "", clears: 0 });

  return {
    search: text,
    searchBoxKey: clears,
    changeSearch: (next: string) => setSearch((current) => ({ ...current, text: next })),
    clearSearch: () => setSearch((current) => ({ text: "", clears: current.clears + 1 })),
  };
}
