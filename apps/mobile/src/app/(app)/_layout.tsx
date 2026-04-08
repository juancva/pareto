/**
 * Authenticated app layout with bottom tab navigation.
 *
 * Maps to the web app's sidebar navigation:
 * - Home (dashboard)
 * - Account (profile/settings)
 */
import { Tabs } from "expo-router";
import React from "react";

export default function AppLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: true,
        tabBarActiveTintColor: "#208AEF",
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
    </Tabs>
  );
}
