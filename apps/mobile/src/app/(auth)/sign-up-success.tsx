/**
 * Sign-up success screen (Pareto mobile).
 *
 * Parity with web `/(auth)/sign-up-success`. Shown after `supabase.auth.signUp`
 * returns no session (email confirmation enabled in Supabase project settings).
 * Pareto's default template has email confirmation OFF, so signup auto-routes
 * into `(app)`; forks that flip it back on land here instead.
 */
import { Link } from "expo-router";
import React from "react";
import { View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Text } from "@/components/ui/text";

export default function SignUpSuccessScreen() {
  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="flex-1 justify-center px-6">
        <View className="flex flex-col gap-6">
          <View className="flex flex-col gap-2">
            <Text className="text-2xl font-bold text-foreground">You&apos;re in!</Text>
            <Text className="text-muted-foreground">Your account has been created.</Text>
          </View>
          <Text className="text-foreground">
            Welcome aboard. Check your inbox if email confirmation is required, then sign in
            to access your account.
          </Text>
          <Link href="/(auth)/login">
            <Text className="text-sm text-primary">Continue to sign in</Text>
          </Link>
        </View>
      </View>
    </SafeAreaView>
  );
}
