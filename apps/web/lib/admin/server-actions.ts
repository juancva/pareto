"use server";

import { z } from "zod/v4";

import { logAudit, logError } from "@/lib/logging";
import { requireAdminAction } from "@/lib/auth/action-guards";
import { AUDIT_ACTIONS, ENTITY_TYPES } from "@/lib/audit/types";

/**
 * Whitelist of admin-only audit actions. Keep in sync with AUDIT_ACTIONS.
 * Auth-only actions (login, signup, password_changed, etc.) belong to logAuthEvent.
 */
const ADMIN_AUDIT_ACTIONS = [
  AUDIT_ACTIONS.ROLE_CHANGED,
  AUDIT_ACTIONS.USER_DEACTIVATED,
  AUDIT_ACTIONS.USER_REACTIVATED,
  AUDIT_ACTIONS.USER_DELETED,
  AUDIT_ACTIONS.SETTING_UPDATED,
] as const;

const ADMIN_ENTITY_TYPES = [
  ENTITY_TYPES.USER,
  ENTITY_TYPES.SETTING,
  ENTITY_TYPES.ORGANIZATION,
] as const;

const adminLogSchema = z.object({
  action: z.enum(ADMIN_AUDIT_ACTIONS),
  entityType: z.enum(ADMIN_ENTITY_TYPES),
  entityId: z.string().min(1).max(128),
  beforeData: z.record(z.string(), z.unknown()).optional(),
  afterData: z.record(z.string(), z.unknown()).optional(),
});

/**
 * Records an admin action in audit_logs.
 *
 * Security: gated by requireAdminAction (active user + app_role=admin) and
 * Zod-validated input. The function is exported from a "use server" module,
 * so anyone authenticated can POST to its endpoint; the guard prevents
 * non-admin callers from injecting fake admin-action audit rows.
 *
 * Fire-and-forget contract: returns Promise<void>, never throws. Invalid input
 * or non-admin caller results in a silent no-op (with logError trace).
 */
export async function logAdminAction(input: unknown): Promise<void> {
  const parsed = adminLogSchema.safeParse(input);
  if (!parsed.success) {
    void logError("logAdminAction", "invalid_input", {
      issues: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.code}`).join("; "),
    });
    return;
  }

  try {
    const ctx = await requireAdminAction();
    if ("error" in ctx) {
      void logError("logAdminAction", "forbidden", { reason: ctx.error });
      return;
    }

    await logAudit({
      userId: ctx.user.id,
      action: parsed.data.action,
      entityType: parsed.data.entityType,
      entityId: parsed.data.entityId,
      beforeData: parsed.data.beforeData,
      afterData: parsed.data.afterData,
    });
  } catch (err) {
    void logError("logAdminAction", err instanceof Error ? err.message : String(err), {
      action: parsed.data.action,
    });
  }
}
