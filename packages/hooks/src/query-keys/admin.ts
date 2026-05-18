export const adminKeys = {
  all: ["admin"] as const,
  users: (filters?: Record<string, unknown>) =>
    (filters === undefined
      ? [...adminKeys.all, "users"]
      : [...adminKeys.all, "users", filters]) as readonly unknown[],
  auditLogs: (filters?: Record<string, unknown>) =>
    (filters === undefined
      ? [...adminKeys.all, "audit-logs"]
      : [...adminKeys.all, "audit-logs", filters]) as readonly unknown[],
};
