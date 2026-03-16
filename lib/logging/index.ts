/**
 * Centralized server-side logging API.
 * Wraps Supabase RPC functions for system_logs, audit_logs, analytics_events, integration_logs.
 * All functions swallow errors silently — logging must never crash app flow.
 * Server-only: do not import from client components.
 */

import { createClient } from "@/lib/supabase/server";
import type {
  AuditEventPayload,
  AnalyticsEventPayload,
  IntegrationLogPayload,
  LogLevel,
} from "./types";

// ---------- Internal helper ----------

async function callRpc(
  fnName: string,
  params: Record<string, unknown>,
): Promise<void> {
  try {
    const supabase = await createClient();
    await supabase.rpc(fnName, params);
  } catch {
    // Swallow — logging must never crash app flow
  }
}

// ---------- System logs (log_event) ----------

function logSystem(
  level: LogLevel,
  source: string,
  message: string,
  context?: Record<string, unknown>,
): Promise<void> {
  return callRpc("log_event", {
    p_level: level,
    p_source: source,
    p_message: message,
    p_context: context ?? {},
  });
}

/** Log an error-level system event */
export function logError(
  source: string,
  message: string,
  context?: Record<string, unknown>,
): Promise<void> {
  return logSystem("error", source, message, context);
}

/** Log a warn-level system event */
export function logWarn(
  source: string,
  message: string,
  context?: Record<string, unknown>,
): Promise<void> {
  return logSystem("warn", source, message, context);
}

/** Log an info-level system event */
export function logInfo(
  source: string,
  message: string,
  context?: Record<string, unknown>,
): Promise<void> {
  return logSystem("info", source, message, context);
}

/** Log a debug-level system event */
export function logDebug(
  source: string,
  message: string,
  context?: Record<string, unknown>,
): Promise<void> {
  return logSystem("debug", source, message, context);
}

// ---------- Audit logs ----------

/** Record an audit trail entry for a user action */
export function logAudit(payload: AuditEventPayload): Promise<void> {
  return callRpc("log_audit_event", {
    p_user_id: payload.userId,
    p_action: payload.action,
    p_entity_type: payload.entityType ?? null,
    p_entity_id: payload.entityId ?? null,
    p_before_data: payload.beforeData ?? null,
    p_after_data: payload.afterData ?? null,
    p_ip_address: payload.ipAddress ?? null,
  });
}

// ---------- Analytics events ----------

/** Record a server-side analytics event */
export function logAnalytics(payload: AnalyticsEventPayload): Promise<void> {
  return callRpc("log_analytics_event", {
    p_user_id: payload.userId ?? null,
    p_event_name: payload.eventName,
    p_properties: payload.properties ?? null,
    p_session_id: payload.sessionId ?? null,
  });
}

// ---------- Integration logs ----------

/** Record an inbound/outbound third-party API call */
export function logIntegration(payload: IntegrationLogPayload): Promise<void> {
  return callRpc("log_integration_event", {
    p_service: payload.service,
    p_direction: payload.direction,
    p_status_code: payload.statusCode ?? null,
    p_request_summary: payload.requestSummary ?? null,
    p_response_summary: payload.responseSummary ?? null,
    p_duration_ms: payload.durationMs ?? null,
  });
}
