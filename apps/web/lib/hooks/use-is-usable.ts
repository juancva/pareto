"use client";

import { useMinuteClock } from "@/lib/hooks/use-minute-clock";

export interface ExpiringInvitation {
  isUsable: boolean;
  expiresAt: string;
}

export function useHasPassed(moment: string | undefined): boolean {
  const now = useMinuteClock();
  return now !== null && moment !== undefined && now >= Date.parse(moment);
}

export function useIsUsable({ isUsable, expiresAt }: ExpiringInvitation): boolean {
  const hasExpired = useHasPassed(expiresAt);
  return isUsable && !hasExpired;
}
