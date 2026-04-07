"use server";

import { createClient } from "@/lib/supabase/server";
import { logAudit, logError } from "@/lib/logging";
import type { AuditAction, EntityType } from "@/lib/audit/types";

interface LogAdminActionParams {
  action: AuditAction;
  entityType: EntityType;
  entityId: string;
  beforeData?: Record<string, unknown>;
  afterData?: Record<string, unknown>;
}

/**
 * Records an admin action in audit_logs.
 * Resolves userId server-side from the session cookie.
 * Fire-and-forget from client hooks; never blocks UI.
 */
export async function logAdminAction(params: LogAdminActionParams): Promise<void> {
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    const userId = data.user?.id ?? null;

    if (userId) {
      await logAudit({
        userId,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId,
        beforeData: params.beforeData,
        afterData: params.afterData,
      });
    }
  } catch (err) {
    void logError("logAdminAction", err instanceof Error ? err.message : String(err), {
      action: params.action,
    });
  }
}
