import { useProfile } from "@blueprint/hooks";
import React from "react";
import { View } from "react-native";

import { Text } from "@/components/ui/text";

export function DashboardWelcomeCard() {
  const { data: profile } = useProfile();
  const greeting = getGreeting();
  const displayName = profile?.firstName || "there";

  return (
    <View className="rounded-xl bg-card p-5">
      <Text className="text-lg font-semibold text-card-foreground">
        {greeting}, {displayName}
      </Text>
      <Text className="mt-1 text-sm text-muted-foreground">
        Here is your overview for today.
      </Text>
    </View>
  );
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}
