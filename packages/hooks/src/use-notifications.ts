"use client";

import { useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { createClient } from "@blueprint/db";
import { toAppError } from "@blueprint/db/errors";
import { notificationKeys } from "./query-keys/notifications";
import { CACHE_TIERS } from "./query-config";
import type { Json } from "@blueprint/types";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// Mapper
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// Realtime (side-effect hook, composed inside useNotifications)
// ---------------------------------------------------------------------------

function useRealtimeNotifications(): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    const supabase = createClient();
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let cancelled = false;

    const setup = async () => {
      try {
        const { data } = await supabase.auth.getClaims();
        const userId = data?.claims?.sub;
        if (!userId || cancelled) return;

        const ch = supabase
          .channel(`user-notifications:${userId}`)
          .on(
            "postgres_changes",
            {
              event: "*",
              schema: "public",
              table: "notifications",
              filter: `user_id=eq.${userId}`,
            },
            () => {
              queryClient.invalidateQueries({
                queryKey: notificationKeys.all,
              });
            },
          )
          .subscribe();

        // If cleanup ran while setup was in flight, remove the channel
        // immediately to prevent leaked subscriptions.
        if (cancelled) {
          supabase.removeChannel(ch);
          return;
        }
        channel = ch;
      } catch {
        // Realtime may fail in local dev or Expo Go; degrade gracefully
      }
    };

    setup();

    return () => {
      cancelled = true;
      if (channel) supabase.removeChannel(channel);
    };
  }, [queryClient]);
}

// ---------------------------------------------------------------------------
// Query hooks
// ---------------------------------------------------------------------------

const PAGE_SIZE = 20;

function useNotifications(page = 1) {
  useRealtimeNotifications();

  return useQuery<NotificationsResult>({
    queryKey: notificationKeys.list(page),
    staleTime: CACHE_TIERS.FRESH,
    placeholderData: (prev) => prev,
    queryFn: async () => {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("get_my_notifications", {
        p_page: page,
        p_page_size: PAGE_SIZE,
      });
      if (error) throw toAppError(error);

      const raw = (data ?? {}) as unknown as {
        data: NotificationRow[];
        total: number;
        page: number;
        page_size: number;
        total_pages: number;
      };

      return {
        notifications: (raw.data ?? []).map(toNotification),
        totalCount: raw.total ?? 0,
        totalPages: raw.total_pages ?? 0,
      };
    },
  });
}

function useUnreadCount() {
  // Ensure realtime subscription is active even when useNotifications is not mounted
  // (e.g., notification-bell in collapsed state only mounts useUnreadCount)
  useRealtimeNotifications();

  return useQuery<number>({
    queryKey: notificationKeys.unreadCount,
    staleTime: CACHE_TIERS.FRESH,
    // Keep the prior count visible during refetches so the badge never flickers
    // to "hidden" (which would briefly misinform the user that they have no unread).
    placeholderData: (prev) => prev,
    queryFn: async () => {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("get_unread_notification_count");
      if (error) throw toAppError(error);
      return Number(data ?? 0);
    },
  });
}

// ---------------------------------------------------------------------------
// Mutation hooks
// ---------------------------------------------------------------------------

function useMarkRead() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (notificationId: number) => {
      const supabase = createClient();
      const { error } = await supabase.rpc("mark_notification_read", {
        p_notification_id: notificationId,
      });
      if (error) throw toAppError(error);
    },
    onMutate: async (notificationId: number) => {
      await queryClient.cancelQueries({ queryKey: [...notificationKeys.all, "list"] });

      const previousLists = queryClient.getQueriesData<NotificationsResult>({
        queryKey: [...notificationKeys.all, "list"],
      });

      // Optimistic: mark as read in cache
      queryClient.setQueriesData<NotificationsResult>(
        { queryKey: [...notificationKeys.all, "list"] },
        (old) => {
          if (!old) return old;
          return {
            ...old,
            notifications: old.notifications.map((n) =>
              n.id === notificationId
                ? { ...n, isRead: true, readAt: new Date().toISOString() }
                : n,
            ),
          };
        },
      );

      // Optimistic: decrement unread count
      const previousUnreadCount = queryClient.getQueryData<number>(notificationKeys.unreadCount);
      queryClient.setQueryData<number>(notificationKeys.unreadCount, (old) =>
        old && old > 0 ? old - 1 : 0,
      );

      return { previousLists, previousUnreadCount };
    },
    onError: (_err, _id, context) => {
      if (context?.previousLists) {
        for (const [key, data] of context.previousLists) {
          queryClient.setQueryData(key, data);
        }
      }
      if (context?.previousUnreadCount !== undefined) {
        queryClient.setQueryData(notificationKeys.unreadCount, context.previousUnreadCount);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: notificationKeys.all });
    },
  });
}

function useMarkAllRead() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      const supabase = createClient();
      const { error } = await supabase.rpc("mark_all_notifications_read");
      if (error) throw toAppError(error);
    },
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: notificationKeys.all });

      const previousLists = queryClient.getQueriesData<NotificationsResult>({
        queryKey: notificationKeys.all,
      });

      // Optimistic: mark all as read
      queryClient.setQueriesData<NotificationsResult>(
        { queryKey: [...notificationKeys.all, "list"] },
        (old) => {
          if (!old) return old;
          const now = new Date().toISOString();
          return {
            ...old,
            notifications: old.notifications.map((n) =>
              n.isRead ? n : { ...n, isRead: true, readAt: now },
            ),
          };
        },
      );

      const previousUnreadCount = queryClient.getQueryData<number>(notificationKeys.unreadCount);
      queryClient.setQueryData<number>(notificationKeys.unreadCount, 0);

      return { previousLists, previousUnreadCount };
    },
    onError: (_err, _vars, context) => {
      if (context?.previousLists) {
        for (const [key, data] of context.previousLists) {
          queryClient.setQueryData(key, data);
        }
      }
      if (context?.previousUnreadCount !== undefined) {
        queryClient.setQueryData(notificationKeys.unreadCount, context.previousUnreadCount);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: notificationKeys.all });
    },
  });
}

export { useNotifications, useUnreadCount, useMarkRead, useMarkAllRead };
export type { Notification, NotificationType, NotificationsResult };
