"use client";

import { useState } from "react";

export function useOpenRow<Row extends { id: string }>(rows: readonly Row[] | undefined) {
  const [opened, setOpened] = useState<Row | null>(null);
  const latest = opened && rows ? rows.find(({ id }) => id === opened.id) : opened;
  if (opened && !latest) setOpened(null);
  return [latest ?? null, setOpened] as const;
}
