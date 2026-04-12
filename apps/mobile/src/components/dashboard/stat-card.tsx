import type { LucideIcon } from "lucide-react-native";
import React from "react";
import { View } from "react-native";

import { Text } from "@/components/ui/text";

type StatCardProps = {
  title: string;
  value: string;
  icon: LucideIcon;
};

export function DashboardStatCard({ title, value, icon: Icon }: StatCardProps) {
  return (
    <View
      className="flex-1 rounded-xl bg-card p-4"
      accessible
      accessibilityRole="summary"
      accessibilityLabel={`${title}: ${value}`}
    >
      <View className="mb-2 h-9 w-9 items-center justify-center rounded-lg bg-primary/10">
        <Icon size={18} className="text-primary" />
      </View>
      <Text className="text-2xl font-bold text-card-foreground">{value}</Text>
      <Text className="text-xs text-muted-foreground">{title}</Text>
    </View>
  );
}
