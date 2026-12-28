"use client";

import { useQuery } from "@tanstack/react-query";
import { createClient } from "@repo/db";

import { adminAuditLogsQueryOptions, type AuditLogParams } from "./queries/admin-audit-logs";

export function useAdminAuditLogs(params: AuditLogParams) {
  return useQuery(adminAuditLogsQueryOptions(createClient(), params));
}
