import "server-only";

import { errorDetail } from "@repo/db/errors";
import type { Database } from "@repo/types";
import type { AuditAction, AuditEntityType } from "@/lib/audit/types";
import { createServiceClient } from "@/lib/supabase/service";
import { reportError } from "@/lib/observability";
import { keepServerAliveUntil } from "@/lib/logging/keep-server-alive";
import { checkRateLimit } from "../../../../supabase/functions/_shared/rate-limit.ts";
import { sanitize, scrubMessage } from "@/lib/logging/sanitizer";

const ALERT_LIMIT = { maxRequests: 10, windowSeconds: 60 };

export interface LogErrorOpts {
  alert?: boolean;
  fingerprint?: string;
}

function cleanContext(context: Record<string, unknown>) {
  try {
    return sanitize(context);
  } catch {
    return { context: "It could not be cleaned, so it was discarded" };
  }
}

export function logError(
  source: string,
  rawMessage: string,
  rawContext: Record<string, unknown> = {},
  { alert = true, fingerprint: ownFingerprint }: LogErrorOpts = {},
): Promise<void> {
  const message = scrubMessage(rawMessage);
  const context = cleanContext(rawContext);
  const timestamp = new Date().toISOString();
  console.error(JSON.stringify({ level: "error", source, message, timestamp, context }));

  const fingerprint = ownFingerprint ?? `${source}: ${message}`;
  if (!alert || !checkRateLimit(`alert:${fingerprint}`, ALERT_LIMIT).allowed) {
    return Promise.resolve();
  }
  const delivery = reportError(new Error(message), {
    ...context,
    source,
    $exception_fingerprint: fingerprint,
  });
  keepServerAliveUntil(delivery);
  return delivery;
}

type GeneratedAuditArgs = Database["public"]["Functions"]["log_audit_event"]["Args"];
type AuditArgs = {
  [Name in keyof GeneratedAuditArgs]: Name extends "p_action"
    ? GeneratedAuditArgs[Name]
    : GeneratedAuditArgs[Name] | null;
};
interface AuditClient {
  rpc(name: "log_audit_event", params?: AuditArgs): PromiseLike<{ error: unknown }>;
}

type AuditEventPayload = {
  actorId: string | null;
  action: AuditAction;
  entityType?: AuditEntityType;
  entityId?: string;
  beforeData?: Record<string, unknown>;
  afterData?: Record<string, unknown>;
};

function auditParams(payload: AuditEventPayload): AuditArgs {
  return {
    p_actor_id: payload.actorId,
    p_action: payload.action,
    p_entity_type: payload.entityType ?? null,
    p_entity_id: payload.entityId ?? null,
    p_before_data: sanitize(payload.beforeData) ?? null,
    p_after_data: sanitize(payload.afterData) ?? null,
  };
}

export async function requireAudit(payload: AuditEventPayload): Promise<void> {
  const supabase: AuditClient = createServiceClient();
  const { error } = await supabase.rpc("log_audit_event", auditParams(payload));
  if (error) {
    throw new Error(`The audit row was not written: ${errorDetail(error).message}`, {
      cause: error,
    });
  }
}

async function writeOrReport(payload: AuditEventPayload): Promise<void> {
  try {
    await requireAudit(payload);
  } catch (error) {
    await logError("audit", "An action is not in the Audit Log", {
      action: payload.action,
      error: errorDetail(error).message,
    });
  }
}

export function logAudit(payload: AuditEventPayload): Promise<void> {
  const write = writeOrReport(payload);
  keepServerAliveUntil(write);
  return write;
}
