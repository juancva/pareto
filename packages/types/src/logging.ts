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

export type IntegrationLogPayload = {
  service: string;
  direction: "inbound" | "outbound";
  statusCode?: number;
  requestSummary?: string;
  responseSummary?: string;
  durationMs?: number;
};
