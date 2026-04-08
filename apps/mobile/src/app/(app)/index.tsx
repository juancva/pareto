/**
 * Home screen (authenticated).
 *
 * Equivalent to /portal/dashboard on web.
 */
import React from "react";
import { Text, View } from "react-native";

import { useAuth } from "@/lib/auth-context";

export default function HomeScreen() {
  const { session } = useAuth();

  return (
    <View className="flex-1 bg-background p-6">
      <Text className="text-lg font-semibold text-foreground">
        Welcome to Blueprint
      </Text>
      <Text className="mt-2 text-muted-foreground">
        {session?.user?.email ?? "Not signed in"}
      </Text>
    </View>
  );
}
