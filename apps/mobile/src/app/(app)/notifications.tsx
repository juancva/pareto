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
} from "@blueprint/hooks";
import { useRouter } from "expo-router";
import { Bell } from "lucide-react-native";
import React from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import type { Notification } from "@blueprint/hooks";

import { Text } from "@/components/ui/text";
import { safeRouteFromPayload } from "@/lib/notifications/route-allowlist";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function relativeTime(isoDate: string): string {
  const diff = Date.now() - new Date(isoDate).getTime();
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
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
      {/* Unread dot */}
      {!item.isRead && (
        <View className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" />
      )}
      {item.isRead && <View className="mt-1.5 h-2 w-2 shrink-0" />}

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
  const { data, isLoading, isError, isRefetching, refetch } = useNotifications(1);
  const markRead = useMarkRead();
  const markAllRead = useMarkAllRead();

  const notifications = data?.notifications ?? [];

  function handleRowPress(item: Notification) {
    if (!item.isRead) {
      markRead.mutate(item.id);
    }
    const route = safeRouteFromPayload(
      item.metadata as Record<string, unknown> | undefined,
    );
    if (route) {
      router.push(route as never);
    }
  }

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["bottom"]}>
      {/* Header */}
      <View className="flex-row items-center justify-between border-b border-border px-4 py-3">
        <Text className="text-lg font-semibold text-foreground">Notifications</Text>
        <Pressable
          onPress={() => markAllRead.mutate()}
          disabled={markAllRead.isPending}
          accessibilityRole="button"
          accessibilityLabel="Mark all notifications as read"
          className="min-h-11 justify-center"
        >
          <Text className="text-sm font-medium text-primary">
            {markAllRead.isPending ? "Marking…" : "Mark all read"}
          </Text>
        </Pressable>
      </View>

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
            className="rounded-md bg-primary px-4 py-2"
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
          renderItem={({ item }) => (
            <NotificationRow item={item} onPress={handleRowPress} />
          )}
          contentContainerClassName="pb-4"
          refreshControl={
            <RefreshControl refreshing={isRefetching} onRefresh={() => refetch()} />
          }
        />
      )}
    </SafeAreaView>
  );
}
