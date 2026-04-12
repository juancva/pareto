"use client";

import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createClient } from "@blueprint/db";
import { adminKeys } from "./query-keys/admin";

/**
 * Subscribes to Realtime broadcast on audit_logs inserts and invalidates
 * the admin audit logs cache. Side-effect only (returns void).
 */
function useRealtimeAdminAuditLogs(): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    const supabase = createClient();

    const channel = supabase
      .channel("admin-audit-logs-updates")
      .on("broadcast", { event: "audit_log_created" }, () => {
        queryClient.invalidateQueries({ queryKey: adminKeys.auditLogs() });
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [queryClient]);
}

export { useRealtimeAdminAuditLogs };
