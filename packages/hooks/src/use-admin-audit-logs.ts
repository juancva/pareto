"use client";

import { useQuery } from "@tanstack/react-query";
import { createClient } from "@pareto/db";

import { adminAuditLogsKeys } from "./query-keys/admin";
import { useRealtimeChannel } from "./use-realtime-channel";
import { adminAuditLogsQueryOptions, type AuditLogParams } from "./queries/admin-audit-logs";

/** Fetches a cursor-paginated page of admin audit logs with filters. Includes a
 *  Realtime subscription that invalidates on audit_log_created events. The DTO
 *  types (AuditLogEntry, AuditLogsResponse) are exported from
 *  ./queries/admin-audit-logs. */
export function useAdminAuditLogs(params: AuditLogParams) {
  useRealtimeChannel({
    channel: "admin-audit-logs-updates",
    event: "audit_log_created",
    invalidateKey: adminAuditLogsKeys.all,
  });

  return useQuery(adminAuditLogsQueryOptions(createClient(), params));
}
