"use client";

import { useQuery } from "@tanstack/react-query";
import { createClient } from "@repo/db";

import { notificationFlagsQueryOptions } from "./queries/notification-flags";

export function useNotificationFlags() {
  return useQuery(notificationFlagsQueryOptions(createClient()));
}
