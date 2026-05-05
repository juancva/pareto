import { useAdminUsers, type AdminUser } from "@blueprint/hooks";
import React, { useCallback } from "react";
import {
  ActivityIndicator,
  FlatList,
  type ListRenderItem,
  Pressable,
  RefreshControl,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Text } from "@/components/ui/text";

const ItemSeparator = () => <View className="h-2" />;

// Unicode-safe first glyph (handles surrogate pairs for emoji names).
function firstGlyph(source: string): string {
  const iter = source[Symbol.iterator]();
  const first = iter.next();
  return first.done ? "" : first.value;
}

const JOINED_DATE_FORMAT: Intl.DateTimeFormatOptions = {
  year: "numeric",
  month: "short",
  day: "numeric",
};

interface UserRowProps {
  item: AdminUser;
}

const UserRow = React.memo(function UserRow({ item }: UserRowProps) {
  const initial = (firstGlyph(item.firstName ?? "") || firstGlyph(item.email) || "?").toUpperCase();
  // Explicit "en-US" avoids server/client drift and keeps joined dates consistent across devices.
  const joined = new Date(item.createdAt).toLocaleDateString("en-US", JOINED_DATE_FORMAT);
  return (
    <View
      className="flex flex-row items-center gap-3 rounded-xl bg-card p-4"
      accessibilityRole="summary"
      accessibilityLabel={`${item.email}, role ${item.appRole}, joined ${joined}`}
    >
      <View className="h-10 w-10 items-center justify-center rounded-full bg-muted">
        <Text className="text-sm font-semibold text-muted-foreground">
          {initial}
        </Text>
      </View>
      <View className="min-w-0 flex-1">
        <Text className="font-medium text-card-foreground" numberOfLines={1}>
          {item.email}
        </Text>
        <Text className="text-xs text-muted-foreground">
          {item.appRole} · Joined {joined}
        </Text>
      </View>
      <View className="rounded-full bg-primary/10 px-2 py-1">
        <Text className="text-xs font-medium text-primary">{item.appRole}</Text>
      </View>
    </View>
  );
});

export default function AdminUsersScreen() {
  const { data, isLoading, isRefetching, error, refetch } = useAdminUsers();
  const users = data?.users ?? [];

  const renderItem = useCallback<ListRenderItem<AdminUser>>(
    ({ item }) => <UserRow item={item} />,
    [],
  );

  if (isLoading) {
    return (
      <SafeAreaView className="flex-1 bg-background" edges={["bottom"]}>
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator
            accessibilityLabel="Loading users"
            accessibilityRole="progressbar"
          />
        </View>
      </SafeAreaView>
    );
  }

  if (error) {
    return (
      <SafeAreaView className="flex-1 bg-background" edges={["bottom"]}>
        <View className="flex-1 items-center justify-center gap-4 px-6">
          <Text className="text-destructive">Could not load users.</Text>
          <Pressable
            onPress={() => refetch()}
            className="min-h-11 min-w-11 items-center justify-center rounded-lg bg-primary px-4 py-2"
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
      <SafeAreaView className="flex-1 bg-background" edges={["bottom"]}>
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
        ItemSeparatorComponent={ItemSeparator}
        renderItem={renderItem}
        initialNumToRender={15}
        removeClippedSubviews
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => refetch()}
          />
        }
      />
    </SafeAreaView>
  );
}
