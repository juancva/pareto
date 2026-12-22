import "server-only";

import { createServiceClient } from "@/lib/supabase/service";
import { reportError } from "@/lib/observability";
import { keepServerAliveUntil } from "@/lib/logging/keep-server-alive";
import { sanitize, scrubMessage } from "@/lib/logging/sanitizer";
import type {
  AuditEventPayload,
  AnalyticsEventPayload,
  IntegrationLogPayload,
  LogLevel,
  Database,
} from "@repo/types";

type LoggingRpcName = keyof Database["public"]["Functions"];

function sanitizeContext(context?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!context) return context;
  return sanitize(context) as Record<string, unknown>;
}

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
  try {
    const params = buildParams();
    const supabase = createServiceClient();
    const { error } = await supabase.rpc(fnName, params as never);
    if (error) throw new Error(`RPC ${fnName} failed`, { cause: error });
  } catch (err) {
    if (!alert) {
      await reportError(err instanceof Error ? err : new Error(`RPC ${fnName} failed`), { fnName });
    }
    if (process.env.NODE_ENV !== "production") {
      console.error(`[logging] ${fnName} failed:`, err);
    }
  }
  await alert;
}

export interface LogErrorOpts {
  alert?: boolean;
}

function logEventParams(
  level: LogLevel,
  source: string,
  message: string,
  context?: Record<string, unknown>,
) {
  return {
    p_level: level,
    p_source: source,
    p_message: scrubMessage(message),
    p_context: sanitizeContext(context) ?? {},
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
  if (!opts?.alert) return logEvent("error", source, message, context);

  try {
    const params = logEventParams("error", source, message, context);
    const alert = reportError(new Error(params.p_message), { source, ...params.p_context });
    return callRpc("log_event", () => params, alert);
  } catch {
    return logEvent("error", source, message, context);
  }
}

export function logWarn(
  source: string,
  message: string,
  context?: Record<string, unknown>,
): Promise<void> {
  return logEvent("warn", source, message, context);
}

export function logInfo(
  source: string,
  message: string,
  context?: Record<string, unknown>,
): Promise<void> {
  return logEvent("info", source, message, context);
}

export function logDebug(
  source: string,
  message: string,
  context?: Record<string, unknown>,
): Promise<void> {
  return logEvent("debug", source, message, context);
}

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

export function logAnalytics(payload: AnalyticsEventPayload): Promise<void> {
  return callRpc("log_analytics_event", () => ({
    p_user_id: payload.userId ?? null,
    p_event_name: payload.eventName,
    p_properties: sanitize(payload.properties) ?? null,
    p_session_id: payload.sessionId ?? null,
  }));
}

export function logIntegration(payload: IntegrationLogPayload): Promise<void> {
  return callRpc("log_integration_event", () => ({
    p_service: payload.service,
    p_direction: payload.direction,
    p_status_code: payload.statusCode ?? null,
    p_request_summary: sanitize(payload.requestSummary) ?? null,
    p_response_summary: sanitize(payload.responseSummary) ?? null,
    p_duration_ms: payload.durationMs ?? null,
  }));
}
