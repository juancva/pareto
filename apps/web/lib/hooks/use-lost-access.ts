"use client";

import { SESSION_ENDED, toAppError } from "@repo/db/errors";
import { useProfileLoss } from "@/lib/hooks/use-profile-loss";

export function useLostAccess(): "deactivated" | "session-ended" | null {
  const { profile, isLost, error } = useProfileLoss((read) => !read?.isActive);
  if (isLost) return profile ? "deactivated" : "session-ended";
  return error && SESSION_ENDED.has(toAppError(error).code) ? "session-ended" : null;
}
