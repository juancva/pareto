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
import { tokens } from "@pareto/config/tailwind/tokens";
import { Tabs, useRouter } from "expo-router";
import { House, User } from "lucide-react-native";
import React, { useEffect, useRef } from "react";
import { useColorScheme } from "react-native";

import {
  ErrorBoundaryScreen,
  type ErrorBoundaryScreenProps,
} from "@/components/error-boundary-screen";
import { NotificationBell } from "@/components/notification-bell";

// expo-notifications and related modules are not available in Expo Go
// (removed in SDK 53). safeRequire swallows resolution errors so the layout
// loads in Expo Go with no-op fallbacks.
function safeRequire<T>(loader: () => T, fallback: T): T {
  try {
    return loader();
  } catch {
    return fallback;
  }
}

const Notifications = safeRequire<typeof import("expo-notifications") | null>(
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => require("expo-notifications"),
  null,
);

const usePushRegistration = safeRequire<() => void>(
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => require("@/lib/notifications/register").usePushRegistration,
  () => {},
);

const safeRouteFromPayload = safeRequire<
  ((data: Record<string, unknown> | undefined) => string | null) | null
>(
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => require("@/lib/notifications/route-allowlist").safeRouteFromPayload,
  null,
);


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
    if (!Notifications || !safeRouteFromPayload) return;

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
    // Module-level Notifications/safeRouteFromPayload are stable; routerRef
    // captures the latest router without re-subscribing the listener.
  }, []);
}

// ---------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------

export default function AppLayout() {
  usePushRegistration();
  useNotificationDeepLink();
  const colorScheme = useColorScheme();
  const themeTokens = colorScheme === "dark" ? tokens.dark : tokens.light;

  return (
    <Tabs
      screenOptions={{
        headerShown: true,
        tabBarActiveTintColor: themeTokens.primary,
        headerRight: () => <NotificationBell />,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Home",
          tabBarLabel: "Home",
          tabBarIcon: ({ color, size }) => <House size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="account"
        options={{
          title: "Account",
          tabBarLabel: "Account",
          tabBarIcon: ({ color, size }) => <User size={size} color={color} />,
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
      <Tabs.Screen
        name="admin"
        options={{
          // Hidden from tab bar; accessible via Account screen (role-gated)
          href: null,
          title: "Admin",
        }}
      />
      <Tabs.Screen
        name="legal/[slug]"
        options={{
          // Hidden from tab bar; reached via deep link or "Legal" entry
          // points (e.g., sign-up footer, account screen).
          href: null,
          title: "Legal",
        }}
      />
    </Tabs>
  );
}
