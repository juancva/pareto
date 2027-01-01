"use client";

import { SESSION_ENDED, toAppError } from "@repo/db/errors";
import { useProfileReadHere } from "@/lib/hooks/use-profile-read-here";

export function useLostAccess(): "deactivated" | "session-ended" | null {
  const { data: profile, error, isReadHere } = useProfileReadHere();
  if (!isReadHere) return null;
  if (profile?.isActive === false) return "deactivated";
  const isNobody = profile === null || (error && SESSION_ENDED.has(toAppError(error).code));
  return isNobody ? "session-ended" : null;
}
