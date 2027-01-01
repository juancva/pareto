import "server-only";

import { errorDetail } from "@repo/db/errors";
import type { Database } from "@repo/types";
import type { AuditAction, AuditEntityType } from "@/lib/audit/types";
import { createServiceClient } from "@/lib/supabase/service";
import { reportError } from "@/lib/observability";
import { keepServerAliveUntil } from "@/lib/logging/keep-server-alive";
import { checkRateLimit } from "../../../../supabase/functions/_shared/rate-limit.ts";
import { sanitize, scrubMessage } from "@/lib/logging/sanitizer";

type LoggingRpcName = "log_event" | "log_audit_event";
type Functions = Database["public"]["Functions"];
type EventArgs = Functions["log_event"]["Args"];
type GeneratedAuditArgs = Functions["log_audit_event"]["Args"];
type AuditArgs = {
  [Name in keyof GeneratedAuditArgs]: Name extends "p_action"
    ? GeneratedAuditArgs[Name]
    : GeneratedAuditArgs[Name] | null;
};
interface LoggingArgs {
  log_event: EventArgs;
  log_audit_event: AuditArgs;
}
interface LoggingClient {
  rpc(name: LoggingRpcName, params?: EventArgs | AuditArgs): PromiseLike<{ error: unknown }>;
}

function callRpc<Name extends LoggingRpcName>(
  fnName: Name,
  buildParams: () => LoggingArgs[Name],
  alert?: Promise<void>,
): Promise<void> {
  const write = writeRow(fnName, buildParams, alert);
  keepServerAliveUntil(write);
  return write;
}

async function writeRow(
  fnName: LoggingRpcName,
  buildParams: () => EventArgs | AuditArgs,
  alert?: Promise<void>,
): Promise<void> {
  let params: Partial<EventArgs & AuditArgs> = {};
  try {
    const built = buildParams();
    params = built;
    const supabase: LoggingClient = createServiceClient();
    const { error } = await supabase.rpc(fnName, built);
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
  } satisfies EventArgs;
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
};

function auditParams(payload: AuditEventPayload): AuditArgs {
  return {
    p_user_id: payload.userId,
    p_action: payload.action,
    p_entity_type: payload.entityType ?? null,
    p_entity_id: payload.entityId ?? null,
    p_before_data: sanitize(payload.beforeData) ?? null,
    p_after_data: sanitize(payload.afterData) ?? null,
    p_ip_address: payload.ipAddress ?? null,
  };
}

export function logAudit(payload: AuditEventPayload): Promise<void> {
  return callRpc("log_audit_event", () => auditParams(payload));
}

export async function requireAudit(payload: AuditEventPayload): Promise<void> {
  const supabase: LoggingClient = createServiceClient();
  const { error } = await supabase.rpc("log_audit_event", auditParams(payload));
  if (error) {
    throw new Error(`The audit row was not written: ${errorDetail(error).message}`, {
      cause: error,
    });
  }
}
