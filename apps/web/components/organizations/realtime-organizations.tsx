"use client";

import { useRealtimeOrganizations } from "@repo/hooks";

export function RealtimeOrganizations() {
  useRealtimeOrganizations();
  return null;
}
