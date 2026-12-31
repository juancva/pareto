import "server-only";

import { errorDetail } from "@repo/db/errors";
import type { AuditAction, AuditEntityType } from "@/lib/audit/types";
import { createServiceClient } from "@/lib/supabase/service";
import { reportError } from "@/lib/observability";
import { keepServerAliveUntil } from "@/lib/logging/keep-server-alive";
import { checkRateLimit } from "../../../../supabase/functions/_shared/rate-limit.ts";
import { sanitize, scrubMessage } from "@/lib/logging/sanitizer";

type LoggingRpcName = "log_event" | "log_audit_event";

function callRpc(
  fnName: LoggingRpcName,
  buildParams: () => Record<string, unknown>,
  alert?: Promise<void>,
): Promise<void> {
  const write = writeRow(fnName, buildParams, alert);
  keepServerAliveUntil(write);
  return write;
}

async function writeRow(
  fnName: LoggingRpcName,
  buildParams: () => Record<string, unknown>,
  alert?: Promise<void>,
): Promise<void> {
  let params: Record<string, unknown> = {};
  try {
    params = buildParams();
    const supabase = createServiceClient();
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the generated argument types reject null, which these functions accept
    const { error } = await supabase.rpc(fnName, params as never);
    if (error) throw new Error(`RPC ${fnName} failed`, { cause: error });
  } catch (err) {
    if (!alert) {
      await reportError(err instanceof Error ? err : new Error(`RPC ${fnName} failed`), { fnName });
    }
    const { message, providerCode } = errorDetail(err instanceof Error ? (err.cause ?? err) : err);
    console.error(`[logging] ${fnName} failed: ${scrubMessage(message)}`, {
      code: providerCode,
      source: params.p_source,
      message: params.p_message,
      action: params.p_action,
    });
  }
  await alert;
}

const ALERT_LIMIT = { maxRequests: 10, windowSeconds: 60 };

export interface LogErrorOpts {
  alert?: boolean;
  fingerprint?: string;
}

function logEventParams(source: string, message: string, context?: Record<string, unknown>) {
  return {
    p_level: "error",
    p_source: source,
    p_message: scrubMessage(message),
    p_context: context ? sanitize(context) : {},
  };
}

function logEvent(...event: Parameters<typeof logEventParams>): Promise<void> {
  return callRpc("log_event", () => logEventParams(...event));
}

export function logError(
  source: string,
  message: string,
  context?: Record<string, unknown>,
  opts?: LogErrorOpts,
): Promise<void> {
  if (!opts?.alert) return logEvent(source, message, context);

  try {
    const params = logEventParams(source, message, context);
    const fingerprint = opts.fingerprint ?? `${source}: ${params.p_message}`;
    const alert = checkRateLimit(`alert:${fingerprint}`, ALERT_LIMIT).allowed
      ? reportError(new Error(params.p_message), {
          source,
          ...params.p_context,
          $exception_fingerprint: fingerprint,
        })
      : Promise.resolve();
    return callRpc("log_event", () => params, alert);
  } catch {
    return logEvent(source, message, context);
  }
}

type AuditEventPayload = {
  userId: string | null;
  action: AuditAction;
  entityType?: AuditEntityType;
  entityId?: string;
  beforeData?: Record<string, unknown>;
  afterData?: Record<string, unknown>;
  ipAddress?: string;
  unsafeAuditFullEmail?: boolean;
};

export function logAudit(payload: AuditEventPayload): Promise<void> {
  return callRpc("log_audit_event", () => ({
    p_user_id: payload.userId,
    p_action: payload.action,
    p_entity_type: payload.entityType ?? null,
    p_entity_id: payload.entityId ?? null,
    p_before_data:
      sanitize(payload.beforeData, { exemptEmail: payload.unsafeAuditFullEmail }) ?? null,
    p_after_data:
      sanitize(payload.afterData, { exemptEmail: payload.unsafeAuditFullEmail }) ?? null,
    p_ip_address: payload.ipAddress ?? null,
  }));
}
