import { AUDIT_ACTIONS, ENTITY_TYPES } from "@/lib/audit/types";
import { logAudit, logError } from "@/lib/logging";
import { checkRateLimit } from "../../../../supabase/functions/_shared/rate-limit.ts";

const REFUSAL_RECORD_LIMIT = { maxRequests: 10, windowSeconds: 60 };
const SUPPRESSION_NOTICE_LIMIT = { maxRequests: 1, windowSeconds: 60 };

export type RefusalReason =
  "forbidden" | "deactivated" | "cannot_modify_admin" | "cannot_modify_self" | "target_not_found";

interface Refusal {
  actorId: string;
  attemptedAction: string;
  reason: RefusalReason;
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
        reason,
        ...(recorded ? {} : { further_refusals_suppressed: true }),
      },
    });
  } catch (err) {
    void logError("audit/record-refusal", err instanceof Error ? err.message : String(err), {
      attemptedAction,
      reason,
    });
  }
}
