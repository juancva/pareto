const ALL_KEY = ["notifications"] as const;

export const notificationKeys = {
  all: ALL_KEY,
  list: (page?: number) => [...ALL_KEY, "list", page ?? 1] as const,
  unreadCount: [...ALL_KEY, "unread-count"] as const,
};
