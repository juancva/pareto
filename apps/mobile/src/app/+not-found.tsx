/**
 * Not Found screen for unmatched routes.
 *
 * Expo Router renders this when no route matches the current URL.
 * Required by the expo-router-error-boundaries + expo-router-patterns standards.
 */
import { Link, Stack } from "expo-router";
import React from "react";
import { Text, View } from "react-native";

export default function NotFoundScreen() {
  return (
    <>
      <Stack.Screen options={{ title: "Not Found" }} />
      <View className="flex-1 items-center justify-center bg-background px-6">
        <Text className="mb-2 text-2xl font-semibold text-foreground">
          This screen does not exist.
        </Text>
        <Text className="mb-6 text-center text-base text-muted-foreground">
          The page you were looking for could not be found.
        </Text>
        <Link href="/(app)" className="text-base font-medium text-primary">
          Go to home screen
        </Link>
      </View>
    </>
  );
}
