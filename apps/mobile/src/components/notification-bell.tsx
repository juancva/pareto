/**
 * NotificationBell — header icon with unread badge.
 *
 * Reads unread count from useUnreadCount() and navigates to
 * the /notifications screen on press.
 *
 * Badge caps at 99+. Hidden when count is 0 or loading.
 */
import { useUnreadCount } from "@blueprint/hooks";
import { useRouter } from "expo-router";
import React from "react";
import { Pressable, Text, View } from "react-native";

export function NotificationBell() {
  const router = useRouter();
  const { data: unreadCount } = useUnreadCount();

  const count = unreadCount ?? 0;
  const badgeLabel = count > 99 ? "99+" : String(count);
  const showBadge = count > 0;

  return (
    <Pressable
      onPress={() => router.push("/(app)/notifications")}
      accessibilityLabel={
        showBadge
          ? `Notifications, ${badgeLabel} unread`
          : "Notifications"
      }
      accessibilityRole="button"
      className="relative mr-2 h-10 w-10 items-center justify-center"
    >
      {/* Bell icon via emoji — lucide-react-native is not installed */}
      <Text className="text-2xl text-foreground">🔔</Text>

      {showBadge && (
        <View className="absolute right-0 top-0 min-w-5 items-center justify-center rounded-full bg-destructive px-1">
          <Text className="text-xs font-bold text-destructive-foreground">
            {badgeLabel}
          </Text>
        </View>
      )}
    </Pressable>
  );
}
