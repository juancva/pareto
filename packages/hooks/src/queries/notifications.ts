// Server-safe module (no "use client"): types + mapper + queryOptions factories.
import { queryOptions } from "@tanstack/react-query";
import type { ParetoClient } from "@pareto/db/types";
import { toAppError } from "@pareto/db/errors";
import type { Json, PaginatedOffsetEnvelope } from "@pareto/types";

import { notificationKeys } from "../query-keys/notifications";
import { CACHE_TIERS } from "../query-config";

type NotificationType = "info" | "success" | "warning" | "error" | "system";

interface Notification {
  id: number;
  title: string;
  body: string | null;
  type: NotificationType;
  isRead: boolean;
  readAt: string | null;
  metadata: Json;
  createdAt: string;
}

interface NotificationsResult {
  notifications: Notification[];
  totalCount: number;
  totalPages: number;
}

/** Raw shape of a single notification row inside the RPC envelope. */
interface NotificationRow {
  id: number;
  title: string;
  body: string | null;
  type: string;
  is_read: boolean;
  read_at: string | null;
  metadata: Json;
  created_at: string;
}

const VALID_NOTIFICATION_TYPES = new Set<string>(["info", "success", "warning", "error", "system"]);

function isValidNotificationType(type: string): type is NotificationType {
  return VALID_NOTIFICATION_TYPES.has(type);
}

function toNotification(row: NotificationRow): Notification {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    type: isValidNotificationType(row.type) ? row.type : "info",
    isRead: row.is_read,
    readAt: row.read_at,
    metadata: row.metadata,
    createdAt: row.created_at,
  };
}

const PAGE_SIZE = 20;

/** Paginated notifications for the current user. Same key + mapper on both sides. */
export function notificationsQueryOptions(client: ParetoClient, page = 1) {
  return queryOptions({
    queryKey: notificationKeys.list(page),
    staleTime: CACHE_TIERS.FRESH,
    placeholderData: (prev: NotificationsResult | undefined) => prev,
    queryFn: async (): Promise<NotificationsResult> => {
      const { data, error } = await client.rpc("get_my_notifications", {
        p_page: page,
        p_page_size: PAGE_SIZE,
      });
      if (error) throw toAppError(error);

      const raw = (data ?? {}) as unknown as PaginatedOffsetEnvelope<NotificationRow>;

      return {
        notifications: (raw.data ?? []).map(toNotification),
        totalCount: raw.total ?? 0,
        totalPages: raw.total_pages ?? 0,
      };
    },
  });
}

/** Unread notification count for the bell badge. */
export function unreadCountQueryOptions(client: ParetoClient) {
  return queryOptions({
    queryKey: notificationKeys.unreadCount,
    staleTime: CACHE_TIERS.FRESH,
    // Keep the prior count visible during refetches so the badge never flickers.
    placeholderData: (prev: number | undefined) => prev,
    queryFn: async (): Promise<number> => {
      const { data, error } = await client.rpc("get_unread_notification_count");
      if (error) throw toAppError(error);
      return Number(data ?? 0);
    },
  });
}

export { toNotification };
export type { Notification, NotificationType, NotificationsResult, NotificationRow };
