"use client";

import { SESSION_ENDED, toAppError } from "@repo/db/errors";
import { useProfile } from "@repo/hooks";

export function useLostAccess(): "deactivated" | "session-ended" | null {
  const { data: profile, error } = useProfile();
  if (profile?.isActive === false) return "deactivated";
  const isNobody = profile === null || (error && SESSION_ENDED.has(toAppError(error).code));
  return isNobody ? "session-ended" : null;
}
