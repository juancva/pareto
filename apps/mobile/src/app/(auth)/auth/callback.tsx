/**
 * OAuth callback route.
 *
 * The PKCE flow in lib/auth/oauth.ts handles the redirect via
 * WebBrowser.openAuthSessionAsync and exchanges the code in-process.
 * This route exists only so deep-link resolution has a valid target
 * during edge cases (cold-start deep link). It re-routes the user into
 * the app once the session lands.
 */
import { useRouter } from "expo-router";
import React, { useEffect } from "react";
import { ActivityIndicator, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useAuth } from "@/lib/auth-context";

export default function OAuthCallbackScreen() {
  const router = useRouter();
  const { session, isLoading } = useAuth();

  useEffect(() => {
    if (isLoading) return;
    router.replace(session ? "/(app)" : "/(auth)/login");
  }, [isLoading, session, router]);

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View
        className="flex-1 items-center justify-center"
        accessibilityRole="progressbar"
        accessibilityLabel="Completing sign-in"
      >
        <ActivityIndicator />
      </View>
    </SafeAreaView>
  );
}
