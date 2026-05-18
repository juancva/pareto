/**
 * NotificationBell — header icon with unread badge.
 *
 * Reads unread count from useUnreadCount() and navigates to
 * the /notifications screen on press.
 *
 * Badge caps at 99+. Hidden when count is 0 or loading.
 */
import { useUnreadCount } from "@pareto/hooks";
import { useRouter } from "expo-router";
import { Bell } from "lucide-react-native";
import React from "react";
import { ActivityIndicator, Pressable, View } from "react-native";

import { Text } from "@/components/ui/text";

export function NotificationBell() {
  const router = useRouter();
  const { data: unreadCount, isLoading, isError } = useUnreadCount();

  // On hook error, hide the badge entirely instead of silently showing 0
  // (which would misinform the user that they have no unread notifications).
  const count = isError ? null : (unreadCount ?? 0);
  const showBadge = count !== null && count > 0;
  const badgeLabel = showBadge ? (count > 99 ? "99+" : String(count)) : null;

  return (
    <Pressable
      onPress={() => router.push("/(app)/notifications")}
      accessibilityLabel={
        isLoading
          ? "Loading notifications"
          : badgeLabel
            ? `Notifications, ${badgeLabel} unread`
            : "Notifications"
      }
      accessibilityRole="button"
      className="relative mr-2 h-11 w-11 items-center justify-center"
    >
      <Bell size={24} className="text-foreground" />

      {isLoading && (
        <View className="absolute right-0 top-0 h-5 w-5 items-center justify-center">
          <ActivityIndicator size="small" />
        </View>
      )}

      {!isLoading && showBadge && (
        <View className="absolute right-0 top-0 h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1">
          <Text className="text-xs font-bold text-primary-foreground">
            {badgeLabel}
          </Text>
        </View>
      )}
    </Pressable>
  );
}
