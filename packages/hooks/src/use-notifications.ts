"use client";

import { useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { createClient } from "@pareto/db";
import { toAppError } from "@pareto/db/errors";
import { notificationKeys } from "./query-keys/notifications";
import { CACHE_TIERS } from "./query-config";
import type { AuthChangeEvent } from "@supabase/supabase-js";
import type { Json, PaginatedOffsetEnvelope } from "@pareto/types";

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
// Realtime — module-scoped ref-counted subscription
// ---------------------------------------------------------------------------
//
// Both useNotifications (panel) and useUnreadCount (bell) call this hook;
// without ref-counting, each gets its own channel and cleanup ordering when
// one unmounts before the other leaves a stale postgres_changes subscription
// for ~60ms (the supabase-js channel reaper window). The ref-counter ensures
// exactly one channel exists per QueryClient as long as any consumer is
// mounted, regardless of mount/unmount interleaving.

interface RealtimeRegistration {
  count: number;
  channel: ReturnType<ReturnType<typeof createClient>["channel"]> | null;
  cancelled: boolean;
  // S4-EC01: signedOut tracks SIGNED_OUT firing during in-flight setupChannel().
  // Without it, the post-await assignment `reg.channel = ch` would overwrite the
  // null set by the SIGNED_OUT branch, leaking a channel for the just-ended
  // session until unmount. Mirrors use-realtime-profile.ts S3-C04 fix.
  signedOut: boolean;
}

const realtimeRegistry = new WeakMap<QueryClient, RealtimeRegistration>();

function useRealtimeNotifications(): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    let registration = realtimeRegistry.get(queryClient);
    if (!registration) {
      registration = { count: 0, channel: null, cancelled: false, signedOut: false };
      realtimeRegistry.set(queryClient, registration);
    }

    const reg = registration;
    reg.count += 1;
    reg.cancelled = false;
    reg.signedOut = false;

    // First mount installs the channel; subsequent mounts ride along.
    // postgres_changes (not broadcast) gets ACL from notifications RLS, not
    // from realtime.messages -- so { config: { private: true } } is intentionally
    // absent here (would have no effect). Sibling pattern: use-realtime-channel.ts
    // uses broadcast + private=true; this hook uses postgres_changes + RLS filter.
    const supabase = createClient();

    async function setupChannel() {
      try {
        const { data } = await supabase.auth.getClaims();
        const userId = data?.claims?.sub;
        // S4-EC01: signedOut guards the SIGNED_OUT-during-setup race: if sign-out
        // fires while we are awaiting getClaims(), do not create a channel for
        // the session that just ended.
        if (!userId || reg.cancelled || reg.signedOut) return;

        // Tear down any prior channel before re-subscribing (token refresh path).
        if (reg.channel) {
          supabase.removeChannel(reg.channel);
          reg.channel = null;
        }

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
              queryClient.invalidateQueries({ queryKey: notificationKeys.all });
            },
          )
          .subscribe();

        // S4-EC01: also check signedOut. SIGNED_OUT may fire between the
        // pre-await gate and subscribe() completion; without this branch the
        // channel for the just-ended session would leak until unmount.
        if (reg.cancelled || reg.signedOut) {
          supabase.removeChannel(ch);
          return;
        }
        reg.channel = ch;
      } catch {
        // Realtime may fail in local dev or Expo Go; degrade gracefully
      }
    }

    if (reg.count === 1) {
      void setupChannel();
    }

    // Re-subscribe after TOKEN_REFRESHED (new JWT) and teardown on SIGNED_OUT.
    // Sibling drift caught by iter-6 Wave 3: useRealtimeChannel and
    // useRealtimeProfile already handle these; this hook missed them and
    // silently stopped delivering events ~1h after login.
    const { data: authSub } = supabase.auth.onAuthStateChange((event: AuthChangeEvent) => {
      // S4-C01: rebuild on TOKEN_REFRESHED OR SIGNED_IN (cross-tab sign-in
      // after sign-out fires SIGNED_IN, not TOKEN_REFRESHED).
      if ((event === "TOKEN_REFRESHED" || event === "SIGNED_IN") && reg.count > 0) {
        reg.signedOut = false;
        void setupChannel();
      } else if (event === "SIGNED_OUT") {
        // S4-EC01: set signedOut first to short-circuit any in-flight setup()
        // that is still awaiting getClaims().
        reg.signedOut = true;
        if (reg.channel) {
          supabase.removeChannel(reg.channel);
          reg.channel = null;
        }
      }
    });

    return () => {
      authSub.subscription.unsubscribe();
      reg.count -= 1;
      if (reg.count > 0) return;
      // Last consumer unmounted: tear down. cancelled flag short-circuits any
      // in-flight setup() that is still awaiting getClaims().
      reg.cancelled = true;
      if (reg.channel) {
        supabase.removeChannel(reg.channel);
        reg.channel = null;
      }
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

      const raw = (data ?? {}) as unknown as PaginatedOffsetEnvelope<NotificationRow>;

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
