export type LogLevel = "error" | "warn" | "info" | "debug";

export type SystemLogPayload = {
  level: LogLevel;
  source: string;
  message: string;
  context?: Record<string, unknown>;
};

export type AuditEventPayload = {
  userId: string | null;
  action: string;
  entityType?: string;
  entityId?: string;
  beforeData?: Record<string, unknown>;
  afterData?: Record<string, unknown>;
  ipAddress?: string;
  unsafeAuditFullEmail?: boolean;
};

export type AnalyticsEventPayload = {
  userId?: string;
  eventName: string;
  properties?: Record<string, unknown>;
  sessionId?: string;
};

export type IntegrationLogPayload = {
  service: string;
  direction: "inbound" | "outbound";
  statusCode?: number;
  requestSummary?: string;
  responseSummary?: string;
  durationMs?: number;
};
