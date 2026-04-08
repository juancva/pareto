/**
 * Sign-up screen placeholder.
 *
 * Phase 5 implements full auth forms with react-hook-form + @blueprint/validators.
 */
import { Link } from "expo-router";
import React from "react";
import { Text, View } from "react-native";

export default function SignUpScreen() {
  return (
    <View className="flex-1 items-center justify-center bg-background p-6">
      <Text className="mb-2 text-2xl font-bold text-foreground">
        Create Account
      </Text>
      <Text className="mb-8 text-muted-foreground">
        Sign up for Blueprint
      </Text>
      {/* Phase 5: Replace with registration form */}
      <Text className="text-sm text-muted-foreground">
        Registration form is implemented in Phase 5.
      </Text>
      <Link href="/(auth)/login" className="mt-4">
        <Text className="text-primary">Already have an account? Sign in</Text>
      </Link>
    </View>
  );
}
