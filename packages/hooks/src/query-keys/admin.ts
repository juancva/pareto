export const adminUsersKeys = {
  all: ["admin", "users"] as const,
  list: (filters?: Record<string, unknown>) =>
    (filters === undefined
      ? [...adminUsersKeys.all]
      : [...adminUsersKeys.all, filters]) as readonly unknown[],
};

export const adminAuditLogsKeys = {
  all: ["admin", "audit-logs"] as const,
  list: (filters?: Record<string, unknown>) =>
    (filters === undefined
      ? [...adminAuditLogsKeys.all]
      : [...adminAuditLogsKeys.all, filters]) as readonly unknown[],
};
