"use client";

import { useState } from "react";
import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { toAppError } from "@repo/db/errors";

export function useEditVersion(latest: string, isDirty: boolean) {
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
