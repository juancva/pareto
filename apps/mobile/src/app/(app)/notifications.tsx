/**
 * Notifications list screen (authenticated).
 *
 * Displays paginated notifications from useNotifications(1).
 * Tapping a row marks it read and navigates to metadata.route if present.
 * Header action marks all notifications read.
 */
import {
  useMarkAllRead,
  useMarkRead,
  useNotifications,
} from "@pareto/hooks";
import { useNavigation, useRouter } from "expo-router";
import { Bell } from "lucide-react-native";
import React, { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import type { Notification } from "@pareto/hooks";

import { Text } from "@/components/ui/text";
import { safeRouteFromPayload } from "@/lib/notifications/route-allowlist";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function relativeTime(isoDate: string): string {
  const timestamp = new Date(isoDate).getTime();
  if (Number.isNaN(timestamp)) return "";
  const diff = Date.now() - timestamp;
  if (diff < 0) return "just now";
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (days < 365) return `${months}mo ago`;
  const years = Math.floor(days / 365);
  return `${years}y ago`;
}

// ---------------------------------------------------------------------------
// Row
// ---------------------------------------------------------------------------

interface NotificationRowProps {
  item: Notification;
  onPress: (item: Notification) => void;
}

const NotificationRow = React.memo(function NotificationRow({ item, onPress }: NotificationRowProps) {
  return (
    <Pressable
      onPress={() => onPress(item)}
      accessibilityRole="button"
      accessibilityLabel={`${item.title}${item.isRead ? "" : ", unread"}`}
      accessibilityHint="Tap to view notification"
      className="min-h-11 flex-row items-start gap-3 border-b border-border px-4 py-3"
    >
      {/* Unread dot (transparent when read to preserve alignment) */}
      <View className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${item.isRead ? "bg-transparent" : "bg-primary"}`} />

      <View className="min-w-0 flex-1">
        <Text
          className={`text-sm font-medium ${item.isRead ? "text-muted-foreground" : "text-foreground"}`}
          numberOfLines={1}
        >
          {item.title}
        </Text>
        {item.body ? (
          <Text className="mt-0.5 text-sm text-muted-foreground" numberOfLines={2}>
            {item.body}
          </Text>
        ) : null}
        <Text className="mt-1 text-xs text-muted-foreground">
          {relativeTime(item.createdAt)}
        </Text>
      </View>
    </Pressable>
  );
});

// ---------------------------------------------------------------------------
// Screen
// ---------------------------------------------------------------------------

export default function NotificationsScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const { data, isLoading, isError, isRefetching, refetch } = useNotifications(1);
  const markRead = useMarkRead();
  const markAllRead = useMarkAllRead();
  // Imperative lock prevents double-tap from stacking navigations while the
  // first push is still mid-transition. useRef instead of useState so setting
  // the flag doesn't trigger a re-render mid-tap.
  const navigatingRef = useRef(false);
  const navigateTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const notifications = data?.notifications ?? [];
  const markAllPending = markAllRead.isPending;
  const markAllMutate = markAllRead.mutate;

  const markReadMutate = markRead.mutate;
  const markReadPending = markRead.isPending;
  const handleRowPress = useCallback(
    (item: Notification) => {
      // Block while a navigation from a previous tap is still in flight.
      // markReadPending alone is not enough: mark-read is fire-and-forget and
      // resolves quickly, so a fast second tap can race the router.push.
      if (navigatingRef.current) return;
      if (markReadPending) return;
      if (!item.isRead) {
        markReadMutate(item.id);
      }
      const route = safeRouteFromPayload(
        item.metadata as Record<string, unknown> | undefined,
      );
      if (route) {
        navigatingRef.current = true;
        router.push(route as never);
        // Release shortly after so returning to the list allows a fresh tap.
        // Store in ref so unmount cleanup can cancel the timer (prevents
        // setting state on an unmounted component during fast navigation).
        navigateTimerRef.current = setTimeout(() => {
          navigatingRef.current = false;
          navigateTimerRef.current = null;
        }, 500);
      }
    },
    [markReadMutate, markReadPending, router],
  );

  const renderItem = useCallback(
    ({ item }: { item: Notification }) => (
      <NotificationRow item={item} onPress={handleRowPress} />
    ),
    [handleRowPress],
  );

  // Cancel the navigate-release timer on unmount to avoid setting refs on
  // an unmounted component (fast back-navigation while timer is pending).
  useEffect(() => {
    return () => {
      if (navigateTimerRef.current) {
        clearTimeout(navigateTimerRef.current);
        navigateTimerRef.current = null;
      }
    };
  }, []);

  const hasUnread = notifications.some((n) => !n.isRead);

  // Move the "Mark all read" action into the native Tabs header so the screen
  // does not render a second inline header below the navigation bar. Disabled
  // when there are no unread notifications to prevent wasted RPC calls.
  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => {
        const disabled = markAllPending || !hasUnread;
        return (
          <Pressable
            onPress={() => markAllMutate()}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel="Mark all notifications as read"
            accessibilityState={{ disabled, busy: markAllPending }}
            accessibilityValue={
              markAllPending ? { text: "Marking all notifications as read" } : undefined
            }
            className="min-h-11 min-w-11 justify-center px-4"
          >
            <Text
              className={`text-sm font-medium ${disabled ? "text-muted-foreground" : "text-primary"}`}
            >
              {markAllPending ? "Marking…" : "Mark all read"}
            </Text>
          </Pressable>
        );
      },
    });
  }, [navigation, markAllPending, markAllMutate, hasUnread]);

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["bottom"]}>
      {/* Loading */}
      {isLoading && (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" />
        </View>
      )}

      {/* Error */}
      {isError && !isLoading && (
        <View className="flex-1 items-center justify-center gap-3 p-6">
          <Text className="text-center text-muted-foreground">
            Failed to load notifications.
          </Text>
          <Pressable
            onPress={() => refetch()}
            accessibilityRole="button"
            accessibilityLabel="Retry loading notifications"
            className="min-h-11 min-w-11 rounded-md bg-primary px-4 py-2"
          >
            <Text className="font-medium text-primary-foreground">Retry</Text>
          </Pressable>
        </View>
      )}

      {/* Empty */}
      {!isLoading && !isError && notifications.length === 0 && (
        <View className="flex-1 items-center justify-center p-6">
          <Bell size={40} className="text-muted-foreground" />
          <Text className="mt-4 text-base font-medium text-foreground">
            No notifications yet
          </Text>
          <Text className="mt-1 text-sm text-muted-foreground">
            {"You're all caught up!"}
          </Text>
        </View>
      )}

      {/* List */}
      {!isLoading && !isError && notifications.length > 0 && (
        <FlatList
          data={notifications}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderItem}
          initialNumToRender={15}
          removeClippedSubviews
          contentContainerClassName="pb-4"
          refreshControl={
            <RefreshControl refreshing={isRefetching} onRefresh={() => refetch()} />
          }
        />
      )}
    </SafeAreaView>
  );
}
