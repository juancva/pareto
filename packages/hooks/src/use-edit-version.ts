"use client";

import { useState } from "react";
import { toAppError } from "@repo/db/errors";

export function useEditVersion<Version extends string | undefined>(
  latest: Version,
  isDirty: boolean,
) {
  const [version, setVersion] = useState(latest);
  if (!isDirty && version !== latest) setVersion(latest);
  return { version, continueFrom: setVersion };
}

export const isConflict = (error: unknown): boolean => toAppError(error).code === "conflict";
