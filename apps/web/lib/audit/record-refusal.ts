import { AUDIT_ACTIONS, ENTITY_TYPES } from "@/lib/audit/types";
import { logAudit, logError } from "@/lib/logging";

interface Refusal {
  actorId: string;
  attemptedAction: string;
  reason: string;
  targetUserId?: string;
}

export async function recordRefusal({
  actorId,
  attemptedAction,
  reason,
  targetUserId,
}: Refusal): Promise<void> {
  try {
    await logAudit({
      userId: actorId,
      action: AUDIT_ACTIONS.ACCESS_REFUSED,
      entityType: ENTITY_TYPES.USER,
      entityId: targetUserId,
      afterData: { attempted_action: attemptedAction, reason },
    });
  } catch (err) {
    void logError("audit/record-refusal", err instanceof Error ? err.message : String(err), {
      attemptedAction,
      reason,
    });
  }
}
