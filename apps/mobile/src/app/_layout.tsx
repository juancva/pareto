/**
 * Root layout for Blueprint mobile.
 *
 * Provides: AuthProvider, QueryClientProvider, theme, splash screen.
 * Navigation structure: (auth) for login/signup, (app) for authenticated screens.
 */
import "../global.css";

import { QueryClientProvider } from "@tanstack/react-query";
import { Link, Slot, useRouter, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import React, { useEffect } from "react";
import { Pressable, Text, View } from "react-native";

import { AuthProvider, useAuth } from "@/lib/auth-context";
import "@/lib/env"; // Validate EXPO_PUBLIC_* env vars at startup (fail-fast)
import { reportError } from "@/lib/observability";
import { queryClient, setupQueryClientBridges } from "@/lib/query-client";

/**
 * Root ErrorBoundary. Expo Router calls this when a render error bubbles
 * up to the root layout. Required by the expo-router-error-boundaries standard.
 */
export function ErrorBoundary({
  error,
  retry,
}: {
  error: Error;
  retry: () => void;
}) {
  useEffect(() => {
    reportError(error, { boundary: "root" });
  }, [error]);

  return (
    <View className="flex-1 items-center justify-center bg-background px-6">
      <Text className="mb-2 text-2xl font-semibold text-foreground">
        Something went wrong
      </Text>
      <Text className="mb-6 text-center text-base text-muted-foreground">
        {error.message}
      </Text>
      <Pressable
        onPress={retry}
        className="mb-4 rounded-md bg-primary px-6 py-3"
      >
        <Text className="text-base font-medium text-primary-foreground">
          Try again
        </Text>
      </Pressable>
      <Link href="/(app)" className="text-base font-medium text-primary">
        Go to home screen
      </Link>
    </View>
  );
}

// Keep splash screen visible while we check auth
SplashScreen.preventAutoHideAsync();

function AuthGate() {
  const { session, isLoading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;

    const inAuthGroup = segments[0] === "(auth)";

    if (!session && !inAuthGroup) {
      router.replace("/(auth)/login");
    } else if (session && inAuthGroup) {
      router.replace("/(app)");
    }

    // Hide splash after navigation decision (not before)
    SplashScreen.hideAsync();
  }, [session, isLoading, segments, router]);

  // Render nothing while loading to prevent flash of wrong route
  if (isLoading) return null;

  return <Slot />;
}

export default function RootLayout() {
  useEffect(() => {
    return setupQueryClientBridges();
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <AuthGate />
      </AuthProvider>
    </QueryClientProvider>
  );
}
