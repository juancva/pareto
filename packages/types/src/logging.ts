/** Severity levels matching system_logs CHECK constraint */
export type LogLevel = "error" | "warn" | "info" | "debug";

/** Payload for system_logs via log_event() RPC */
export type SystemLogPayload = {
  level: LogLevel;
  source: string;
  message: string;
  context?: Record<string, unknown>;
};

/** Payload for audit_logs via log_audit_event() RPC */
export type AuditEventPayload = {
  userId: string | null;
  action: string;
  entityType?: string;
  entityId?: string;
  beforeData?: Record<string, unknown>;
  afterData?: Record<string, unknown>;
  ipAddress?: string;
  /**
   * When true, beforeData/afterData skip EMAIL masking so the full email is
   * persisted to audit_logs for forensic reconstruction (e.g. admin email-change).
   * All other secrets (tokens, passwords, etc.) are still fully redacted.
   * Use ONLY for admin-only + append-only audit sinks. Greppable: audit every
   * use of this flag during security review.
   */
  unsafeAuditFullEmail?: boolean;
};

/** Payload for analytics_events via log_analytics_event() RPC */
export type AnalyticsEventPayload = {
  userId?: string;
  eventName: string;
  properties?: Record<string, unknown>;
  sessionId?: string;
};

/** Payload for integration_logs via log_integration_event() RPC */
export type IntegrationLogPayload = {
  service: string;
  direction: "inbound" | "outbound";
  statusCode?: number;
  requestSummary?: string;
  responseSummary?: string;
  durationMs?: number;
};
