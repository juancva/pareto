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
import * as Notifications from "expo-notifications";
import { Tabs, useRouter } from "expo-router";
import React, { useEffect, useRef } from "react";

import {
  ErrorBoundaryScreen,
  type ErrorBoundaryScreenProps,
} from "@/components/error-boundary-screen";
import { NotificationBell } from "@/components/notification-bell";
import { usePushRegistration } from "@/lib/notifications/register";
import { safeRouteFromPayload } from "@/lib/notifications/route-allowlist";

// ---------------------------------------------------------------------------
// Fork checklist: install `lucide-react-native` and replace emoji icons in
// NotificationBell with lucide icons when building real screens. Also add
// tabBarIcon to each Tabs.Screen using lucide icons.
// See: agent-os/standards/frontend/fork-checklist-mobile.md
// ---------------------------------------------------------------------------

/**
 * ErrorBoundary for the authenticated app group.
 * Required by the expo-router-error-boundaries standard.
 */
export function ErrorBoundary(
  props: Omit<ErrorBoundaryScreenProps, "boundary">,
) {
  return <ErrorBoundaryScreen {...props} boundary="(app)" />;
}

// ---------------------------------------------------------------------------
// Deep-link handler hook
// ---------------------------------------------------------------------------

function useNotificationDeepLink(): void {
  const router = useRouter();
  const routerRef = useRef(router);
  routerRef.current = router;

  useEffect(() => {
    const subscription = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        const route = safeRouteFromPayload(
          response.notification.request.content.data as Record<string, unknown> | undefined,
        );
        if (route) {
          routerRef.current.push(route as never);
        }
      },
    );

    return () => subscription.remove();
  }, []);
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
