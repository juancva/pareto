/**
 * Admin dashboard screen.
 *
 * Mirrors web /admin/dashboard: a landing placeholder for admin tooling.
 * Role gating is enforced one level up in admin/_layout.tsx (useProfile +
 * redirect to /(app) on non-admin or error), so this screen can assume the
 * caller is an admin.
 */
import React from "react";
import { ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Text } from "@/components/ui/text";

export default function AdminDashboardScreen() {
  return (
    <SafeAreaView className="flex-1 bg-background" edges={["bottom"]}>
      <ScrollView contentContainerClassName="px-4 py-6">
        <View className="flex flex-col items-center justify-center gap-2 py-12">
          <Text className="text-3xl font-bold text-foreground">Dashboard</Text>
          <Text className="text-center text-muted-foreground">
            Welcome to the admin portal. This is where admin tooling lives.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
