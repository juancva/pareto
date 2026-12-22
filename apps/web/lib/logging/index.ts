/**
 * Centralized server-side logging API.
 * Wraps Supabase RPC functions for system_logs, audit_logs, analytics_events, integration_logs.
 * All functions swallow errors silently: logging must never crash app flow.
 */
import "server-only";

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

// Typed RPC name: the compiler now catches typos in function names (e.g. the
// prior log_error->log_event regression that shipped to production). Using
// keyof ensures any removal or rename in database.types.ts surfaces here as a
// compile error rather than a silent runtime failure.
type LoggingRpcName = keyof Database["public"]["Functions"];

function sanitizeContext(context?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!context) return context;
  return sanitize(context) as Record<string, unknown>;
}

async function callRpc(
  fnName: LoggingRpcName,
  buildParams: () => Record<string, unknown>,
  opts?: { suppressReportFallback?: boolean },
): Promise<void> {
  try {
    // buildParams() runs INSIDE the try so a throwing getter on a payload (or a
    // sanitizer error) is swallowed here and never propagates to the caller.
    // Outhouse principle: logging must never crash app flow.
    const params = buildParams();
    const supabase = createServiceClient();
    // The function name is fully typed (LoggingRpcName) — this is the primary
    // guard against typo regressions (e.g. log_error->log_event). Args are
    // cast to never because the shared helper cannot express per-function arg
    // shapes; validation happens at each typed call site (logError, logAudit…).
    const { error } = await supabase.rpc(fnName, params as never);
    // supabase-js resolves with { error } instead of throwing; route it to the
    // same fallback below so a rejected log write is not lost silently.
    if (error) throw new Error(`RPC ${fnName} failed`, { cause: error });
  } catch (err) {
    // PostHog fallback (separate system from DB logging, no recursion risk).
    // Suppressed on the alert path: logError({ alert: true }) already paged
    // PostHog with the incident payload, so a failing log RPC must not page twice.
    if (!opts?.suppressReportFallback) {
      reportError(err instanceof Error ? err : new Error(`RPC ${fnName} failed`), { fnName });
    }
    if (process.env.NODE_ENV !== "production") {
      console.error(`[logging] ${fnName} failed:`, err);
    }
  }
}

/** Options for logError(). */
export interface LogErrorOpts {
  /**
   * Alertable error (GLOSSARY.md): besides writing system_logs, page PostHog
   * (reportError) with the SAME sanitized payload. Use for errors a human must
   * act on (e.g. GDPR consent write failure) — never hand-build a manual
   * logError + reportError double call.
   */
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
    // Sanitize ONCE; the identical payload goes to both sinks. reportError
    // additionally applies the PostHog scrub policy internally (UUID redaction).
    const params = buildParams();
    reportError(new Error(params.p_message), { source, ...params.p_context });
    return callRpc("log_event", () => params, { suppressReportFallback: true });
  } catch {
    // Sanitization threw before the page went out: fall back to the standard
    // path, whose internal reportError fallback becomes the single page.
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

// logWarn/logDebug are intentional template API (complete 4-level surface);
// forks use them as needed. 0 prod call sites in the base template is expected.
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
  return callRpc("log_audit_event", () => ({
    p_user_id: payload.userId,
    p_action: payload.action,
    p_entity_type: payload.entityType ?? null,
    p_entity_id: payload.entityId ?? null,
    // exemptEmail: when unsafeAuditFullEmail=true, email keys bypass masking so
    // the full old/new address is forensically reconstructible from audit_logs.
    // All other secrets (tokens, passwords, etc.) are still redacted.
    p_before_data:
      sanitize(payload.beforeData, { exemptEmail: payload.unsafeAuditFullEmail }) ?? null,
    p_after_data:
      sanitize(payload.afterData, { exemptEmail: payload.unsafeAuditFullEmail }) ?? null,
    p_ip_address: payload.ipAddress ?? null,
  }));
}

/** Record a server-side analytics event */
export function logAnalytics(payload: AnalyticsEventPayload): Promise<void> {
  return callRpc("log_analytics_event", () => ({
    p_user_id: payload.userId ?? null,
    p_event_name: payload.eventName,
    p_properties: sanitize(payload.properties) ?? null,
    p_session_id: payload.sessionId ?? null,
  }));
}

/** Record an inbound/outbound third-party API call (Resend, OpenRouter, Stripe, etc.) */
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
