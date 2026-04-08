/**
 * Login screen placeholder.
 *
 * Phase 5 implements full auth forms with react-hook-form + @blueprint/validators.
 * This placeholder demonstrates the navigation structure and auth context usage.
 */
import { Link } from "expo-router";
import React from "react";
import { Text, View } from "react-native";

export default function LoginScreen() {
  return (
    <View className="flex-1 items-center justify-center bg-background p-6">
      <Text className="mb-2 text-2xl font-bold text-foreground">
        Blueprint
      </Text>
      <Text className="mb-8 text-muted-foreground">
        Sign in to continue
      </Text>
      {/* Phase 5: Replace with email/password form */}
      <Text className="text-sm text-muted-foreground">
        Auth forms are implemented in Phase 5.
      </Text>
      <Link href="/(auth)/sign-up" className="mt-4">
        <Text className="text-primary">Create an account</Text>
      </Link>
    </View>
  );
}
