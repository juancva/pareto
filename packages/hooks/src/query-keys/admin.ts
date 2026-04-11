export const adminKeys = {
  all: ["admin"] as const,
  users: (filters?: Record<string, unknown>) =>
    [...adminKeys.all, "users", filters] as const,
  auditLogs: (filters?: Record<string, unknown>) =>
    [...adminKeys.all, "audit-logs", filters] as const,
};
