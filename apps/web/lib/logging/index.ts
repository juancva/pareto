import "server-only";

import { after } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { reportError } from "@/lib/observability";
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

function keepServerAliveUntil(write: Promise<void>): void {
  try {
    after(write);
  } catch {
    return;
  }
}

function callRpc(
  fnName: LoggingRpcName,
  buildParams: () => Record<string, unknown>,
  opts?: { suppressReportFallback?: boolean },
): Promise<void> {
  const write = writeRow(fnName, buildParams, opts);
  keepServerAliveUntil(write);
  return write;
}

async function writeRow(
  fnName: LoggingRpcName,
  buildParams: () => Record<string, unknown>,
  opts?: { suppressReportFallback?: boolean },
): Promise<void> {
  try {
    const params = buildParams();
    const supabase = createServiceClient();
    const { error } = await supabase.rpc(fnName, params as never);
    if (error) throw new Error(`RPC ${fnName} failed`, { cause: error });
  } catch (err) {
    if (!opts?.suppressReportFallback) {
      reportError(err instanceof Error ? err : new Error(`RPC ${fnName} failed`), { fnName });
    }
    if (process.env.NODE_ENV !== "production") {
      console.error(`[logging] ${fnName} failed:`, err);
    }
  }
}

export interface LogErrorOpts {
  alert?: boolean;
}

function logSystem(
  level: LogLevel,
  source: string,
  message: string,
  context?: Record<string, unknown>,
  opts?: LogErrorOpts,
): Promise<void> {
  const buildParams = () => ({
    p_level: level,
    p_source: source,
    p_message: scrubMessage(message),
    p_context: sanitizeContext(context) ?? {},
  });
  if (!opts?.alert) return callRpc("log_event", buildParams);

  try {
    const params = buildParams();
    reportError(new Error(params.p_message), { source, ...params.p_context });
    return callRpc("log_event", () => params, { suppressReportFallback: true });
  } catch {
    return callRpc("log_event", buildParams);
  }
}

export function logError(
  source: string,
  message: string,
  context?: Record<string, unknown>,
  opts?: LogErrorOpts,
): Promise<void> {
  return logSystem("error", source, message, context, opts);
}

export function logWarn(
  source: string,
  message: string,
  context?: Record<string, unknown>,
): Promise<void> {
  return logSystem("warn", source, message, context);
}

export function logInfo(
  source: string,
  message: string,
  context?: Record<string, unknown>,
): Promise<void> {
  return logSystem("info", source, message, context);
}

export function logDebug(
  source: string,
  message: string,
  context?: Record<string, unknown>,
): Promise<void> {
  return logSystem("debug", source, message, context);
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
