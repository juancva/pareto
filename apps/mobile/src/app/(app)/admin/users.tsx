import { useAdminUsers } from "@blueprint/hooks";
import React from "react";
import { ActivityIndicator, FlatList, Pressable, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Text } from "@/components/ui/text";

export default function AdminUsersScreen() {
  const { data, isLoading, error, refetch } = useAdminUsers();
  const users = data?.data ?? [];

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
          <Text className="text-destructive">Could not load users.</Text>
          <Pressable
            onPress={() => refetch()}
            className="rounded-lg bg-primary px-4 py-2"
            accessibilityRole="button"
            accessibilityLabel="Retry loading users"
          >
            <Text className="font-medium text-primary-foreground">Retry</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (users.length === 0) {
    return (
      <SafeAreaView className="flex-1 bg-background">
        <View className="flex-1 items-center justify-center px-6">
          <Text className="text-muted-foreground">No users found.</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["bottom"]}>
      <FlatList
        data={users}
        keyExtractor={(item) => item.id}
        contentContainerClassName="px-4 py-4"
        ItemSeparatorComponent={() => <View className="h-2" />}
        renderItem={({ item }) => (
          <View className="flex flex-row items-center gap-3 rounded-xl bg-card p-4">
            <View className="h-10 w-10 items-center justify-center rounded-full bg-muted">
              <Text className="text-sm font-semibold text-muted-foreground">
                {(item.firstName?.[0] ?? item.email[0] ?? "?").toUpperCase()}
              </Text>
            </View>
            <View className="min-w-0 flex-1">
              <Text className="font-medium text-card-foreground" numberOfLines={1}>
                {item.email}
              </Text>
              <Text className="text-xs text-muted-foreground">
                {item.appRole} · Joined {new Date(item.createdAt).toLocaleDateString()}
              </Text>
            </View>
            <View className="rounded-full bg-primary/10 px-2 py-1">
              <Text className="text-xs font-medium text-primary">{item.appRole}</Text>
            </View>
          </View>
        )}
      />
    </SafeAreaView>
  );
}
