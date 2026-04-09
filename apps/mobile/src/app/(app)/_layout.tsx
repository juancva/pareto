/**
 * Authenticated app layout with bottom tab navigation.
 *
 * Maps to the web app's sidebar navigation:
 * - Home (dashboard)
 * - Account (profile/settings)
 *
 * Also handles:
 * - Push token registration via usePushRegistration
 * - Deep-link routing when user taps a notification
 * - NotificationBell in the header right slot
 */
import { tokens } from "@blueprint/config/tailwind/tokens";
import { useRouter } from "expo-router";
import * as Notifications from "expo-notifications";
import { Tabs } from "expo-router";
import React, { useEffect } from "react";

import { NotificationBell } from "@/components/notification-bell";
import { usePushRegistration } from "@/lib/notifications/register";

// ---------------------------------------------------------------------------
// Deep-link handler hook
// ---------------------------------------------------------------------------

function useNotificationDeepLink(): void {
  const router = useRouter();

  useEffect(() => {
    const subscription = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        const route =
          response.notification.request.content.data?.route;
        if (typeof route === "string") {
          router.push(route as never);
        }
      },
    );

    return () => subscription.remove();
  }, [router]);
}

// ---------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------

export default function AppLayout() {
  usePushRegistration();
  useNotificationDeepLink();

  return (
    <Tabs
      screenOptions={{
        headerShown: true,
        tabBarActiveTintColor: tokens.light.primary,
        headerRight: () => <NotificationBell />,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Home",
          tabBarLabel: "Home",
        }}
      />
      <Tabs.Screen
        name="account"
        options={{
          title: "Account",
          tabBarLabel: "Account",
        }}
      />
      <Tabs.Screen
        name="notifications"
        options={{
          // Hidden from tab bar; accessible via bell icon and deep links
          href: null,
          title: "Notifications",
        }}
      />
    </Tabs>
  );
}
