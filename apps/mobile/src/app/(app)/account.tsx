/**
 * Account screen (authenticated).
 *
 * Equivalent to /portal/account on web.
 * Phase 5 adds full profile management with useProfile() from @blueprint/hooks.
 */
import React from "react";
import { Pressable, Text, View } from "react-native";

import { useAuth } from "@/lib/auth-context";

export default function AccountScreen() {
  const { session, signOut } = useAuth();

  return (
    <View className="flex-1 bg-background p-6">
      <Text className="text-lg font-semibold text-foreground">Account</Text>
      <Text className="mt-2 text-muted-foreground">
        {session?.user?.email ?? "Not signed in"}
      </Text>

      <Pressable
        onPress={signOut}
        className="mt-8 rounded-md bg-destructive px-4 py-3"
      >
        <Text className="text-center font-medium text-destructive-foreground">
          Sign Out
        </Text>
      </Pressable>
    </View>
  );
}
