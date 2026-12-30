"use client";

import { useState } from "react";
import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { toAppError } from "@repo/db/errors";

export function useEditVersion<Version extends string | number>(latest: Version, isDirty: boolean) {
  const [version, setVersion] = useState(latest);
  if (!isDirty && version !== latest) setVersion(latest);
  return { version, continueFrom: setVersion };
}

export const isConflict = (error: unknown): boolean => toAppError(error).code === "conflict";

export async function readLatestOnConflict<Reply>(
  queryClient: QueryClient,
  queryKey: QueryKey,
  save: () => Promise<Reply>,
): Promise<Reply> {
  try {
    return await save();
  } catch (error) {
    if (isConflict(error)) {
      await queryClient.invalidateQueries({ queryKey }, { throwOnError: true });
    }
    throw error;
  }
}

interface VersionedSave<Saved> {
  queryKey: QueryKey;
  idField: keyof Saved;
  expectedUpdatedAt: string | null;
  save: () => Promise<Saved>;
}

export async function saveVersioned<Saved extends { updatedAt: string }>(
  queryClient: QueryClient,
  { queryKey, idField, expectedUpdatedAt, save }: VersionedSave<Saved>,
): Promise<Saved> {
  const saved = await readLatestOnConflict(queryClient, queryKey, save);
  const isSameRow = (row: Saved) => row[idField] === saved[idField];
  const replaceEditedRow = (row: Saved) =>
    isSameRow(row) && row.updatedAt === expectedUpdatedAt ? { ...row, ...saved } : row;

  queryClient.setQueryData(queryKey, (cached?: Saved | Saved[] | null) => {
    if (!Array.isArray(cached)) return cached && replaceEditedRow(cached);
    const isFirstSave = expectedUpdatedAt === null && !cached.some(isSameRow);
    return isFirstSave ? [...cached, saved] : cached.map(replaceEditedRow);
  });
  return saved;
}
