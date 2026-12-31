"use client";

import type { AppInvitation } from "@repo/hooks";

import { useMinuteClock } from "@/lib/hooks/use-minute-clock";

export function useIsUsable({ isUsable, expiresAt }: AppInvitation): boolean {
  const now = useMinuteClock();
  return isUsable && (now === null || now < Date.parse(expiresAt));
}
