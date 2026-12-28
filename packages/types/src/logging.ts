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
