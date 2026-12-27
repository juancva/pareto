"use client";

import { useQuery } from "@tanstack/react-query";
import { createClient } from "@repo/db";

import { adminAuditLogsKeys } from "./query-keys/admin";
import { useRealtimeChannel } from "./use-realtime-channel";
import { adminAuditLogsQueryOptions, type AuditLogParams } from "./queries/admin-audit-logs";

export function useAdminAuditLogs(params: AuditLogParams) {
  useRealtimeChannel({
    channel: "admin-audit-logs-updates",
    event: "audit_log_created",
    invalidateKey: adminAuditLogsKeys.all,
  });

  return useQuery(adminAuditLogsQueryOptions(createClient(), params));
}
