import { AUDIT_ACTIONS, ENTITY_TYPES } from "@/lib/audit/types";
import { logAudit, logError } from "@/lib/logging";
import { checkRateLimit } from "@/lib/security/rate-limit";

const REFUSAL_RECORD_LIMIT = { maxRequests: 10, windowSeconds: 60 };
const SUPPRESSION_NOTICE_LIMIT = { maxRequests: 1, windowSeconds: 60 };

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
    const key = `access-refused:${actorId}:${attemptedAction}:${reason}`;
    const recorded = checkRateLimit(key, REFUSAL_RECORD_LIMIT).allowed;
    if (!recorded && !checkRateLimit(`${key}:suppressed`, SUPPRESSION_NOTICE_LIMIT).allowed) return;

    await logAudit({
      userId: actorId,
      action: AUDIT_ACTIONS.ACCESS_REFUSED,
      entityType: ENTITY_TYPES.USER,
      entityId: targetUserId,
      afterData: {
        attempted_action: attemptedAction,
        reason: recorded ? reason : `${reason}:further_refusals_suppressed`,
      },
    });
  } catch (err) {
    void logError("audit/record-refusal", err instanceof Error ? err.message : String(err), {
      attemptedAction,
      reason,
    });
  }
}
