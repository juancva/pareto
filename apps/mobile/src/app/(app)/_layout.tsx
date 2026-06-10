/**
 * Authenticated app layout with bottom tab navigation.
 *
 * Maps to the web app's sidebar navigation:
 * - Home (dashboard)
 * - Account (profile/settings)
 */
import { tokens } from "@repo/config/tailwind/tokens";
import { Tabs } from "expo-router";
import { House, User } from "lucide-react-native";
import React from "react";
import { useColorScheme } from "react-native";

import {
  ErrorBoundaryScreen,
  type ErrorBoundaryScreenProps,
} from "@/components/error-boundary-screen";

/**
 * ErrorBoundary for the authenticated app group.
 * Required by the expo-router-error-boundaries standard.
 */
export function ErrorBoundary(
  props: Omit<ErrorBoundaryScreenProps, "boundary">,
) {
  return <ErrorBoundaryScreen {...props} boundary="(app)" />;
}

export default function AppLayout() {
  const colorScheme = useColorScheme();
  const themeTokens = colorScheme === "dark" ? tokens.dark : tokens.light;

  return (
    <Tabs
      screenOptions={{
        headerShown: true,
        tabBarActiveTintColor: themeTokens.primary,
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
