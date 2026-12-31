"use client";

import { useMinuteClock } from "@/lib/hooks/use-minute-clock";

export interface ExpiringInvitation {
  isUsable: boolean;
  expiresAt: string;
}

export function useIsUsable({ isUsable, expiresAt }: ExpiringInvitation): boolean {
  const now = useMinuteClock();
  return isUsable && (now === null || now < Date.parse(expiresAt));
}
