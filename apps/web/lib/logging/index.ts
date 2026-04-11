/**
 * Centralized server-side logging API.
 * Wraps Supabase RPC functions for system_logs, audit_logs, analytics_events, integration_logs.
 * All functions swallow errors silently — logging must never crash app flow.
 */
import "server-only";

import { createServiceClient } from "@/lib/supabase/service";
import { reportError } from "@/lib/observability";
import type {
  AuditEventPayload,
  AnalyticsEventPayload,
  IntegrationLogPayload,
  LogLevel,
} from "@blueprint/types";

async function callRpc(fnName: string, params: Record<string, unknown>): Promise<void> {
  try {
    const supabase = createServiceClient();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await supabase.rpc(fnName as any, params as any);
  } catch (err) {
    // PostHog fallback (separate system from DB logging, no recursion risk)
    reportError(err instanceof Error ? err : new Error(`RPC ${fnName} failed`), { fnName });
    if (process.env.NODE_ENV !== "production") {
      console.error(`[logging] ${fnName} failed:`, err);
    }
  }
}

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

export function logError(
  source: string,
  message: string,
  context?: Record<string, unknown>,
): Promise<void> {
  return logSystem("error", source, message, context);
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

/** Record a server-side analytics event */
export function logAnalytics(payload: AnalyticsEventPayload): Promise<void> {
  return callRpc("log_analytics_event", {
    p_user_id: payload.userId ?? null,
    p_event_name: payload.eventName,
    p_properties: payload.properties ?? null,
    p_session_id: payload.sessionId ?? null,
  });
}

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

export interface AIUsagePayload {
  featureName: string;
  userId: string | null;
  model: string;
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  finishReason?: string;
}

/**
 * Log a completed LLM call to ai_usage_logs.
 * Non-blocking — errors are swallowed so logging never breaks AI responses.
 * TODO: add migration for log_ai_usage_event RPC (agent-os/standards/integrations/ai-cost-tracking.md)
 */
export function logAIUsage(payload: AIUsagePayload): Promise<void> {
  return callRpc("log_ai_usage_event", {
    p_feature_name: payload.featureName,
    p_user_id: payload.userId ?? null,
    p_model: payload.model,
    p_prompt_tokens: payload.promptTokens ?? null,
    p_completion_tokens: payload.completionTokens ?? null,
    p_total_tokens: payload.totalTokens ?? null,
    p_finish_reason: payload.finishReason ?? null,
  });
}
