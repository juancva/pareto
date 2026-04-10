/**
 * Dashboard screen (authenticated).
 *
 * Equivalent to /portal/dashboard on web.
 * Shows welcome card, stat overview, and quick actions.
 */
import { useProfile } from "@blueprint/hooks";
import { useRouter } from "expo-router";
import { Bell, PenLine, Users } from "lucide-react-native";
import React from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { DashboardStatCard } from "@/components/dashboard/stat-card";
import { DashboardWelcomeCard } from "@/components/dashboard/welcome-card";
import { Text } from "@/components/ui/text";

export default function DashboardScreen() {
  const { data: profile, isLoading, error, refetch } = useProfile();
  const router = useRouter();
  const [refreshing, setRefreshing] = React.useState(false);

  const onRefresh = async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  };

  if (isLoading) {
    return (
      <SafeAreaView className="flex-1 bg-background">
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator />
        </View>
      </SafeAreaView>
    );
  }

  if (error) {
    return (
      <SafeAreaView className="flex-1 bg-background">
        <View className="flex-1 items-center justify-center gap-4 px-6">
          <Text className="text-destructive">Could not load dashboard.</Text>
          <Pressable
            onPress={() => refetch()}
            className="rounded-lg bg-primary px-4 py-2"
            accessibilityRole="button"
            accessibilityLabel="Retry loading dashboard"
          >
            <Text className="font-medium text-primary-foreground">Retry</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["bottom"]}>
      <ScrollView
        contentContainerClassName="px-4 py-6"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        <View className="flex flex-col gap-5">
          {/* Welcome */}
          <DashboardWelcomeCard />

          {/* Stats row */}
          <View className="flex flex-row gap-3">
            <DashboardStatCard title="Notifications" value="0" icon={Bell} />
            <DashboardStatCard title="Team" value="1" icon={Users} />
          </View>

          {/* Quick actions */}
          <View className="flex flex-col gap-2">
            <Text className="text-sm font-medium text-muted-foreground">
              Quick actions
            </Text>
            <View className="flex flex-col gap-2">
              <QuickAction
                label="Edit profile"
                icon={PenLine}
                onPress={() => router.push("/(app)/account")}
              />
              <QuickAction
                label="View notifications"
                icon={Bell}
                onPress={() => router.push("/(app)/notifications")}
              />
            </View>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function QuickAction({
  label,
  icon: Icon,
  onPress,
}: {
  label: string;
  icon: typeof Bell;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      className="flex flex-row items-center gap-3 rounded-xl bg-card p-4 active:opacity-70"
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <View className="h-9 w-9 items-center justify-center rounded-lg bg-muted">
        <Icon size={18} className="text-muted-foreground" />
      </View>
      <Text className="flex-1 font-medium text-card-foreground">{label}</Text>
    </Pressable>
  );
}
