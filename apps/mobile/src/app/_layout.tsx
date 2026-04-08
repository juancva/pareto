/**
 * Root layout for Blueprint mobile.
 *
 * Provides: AuthProvider, QueryClientProvider, theme, splash screen.
 * Navigation structure: (auth) for login/signup, (app) for authenticated screens.
 */
import "../global.css";

import { QueryClientProvider } from "@tanstack/react-query";
import { Slot, useRouter, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import React, { useEffect } from "react";

import { AuthProvider, useAuth } from "@/lib/auth-context";
import "@/lib/env"; // Validate EXPO_PUBLIC_* env vars at startup (fail-fast)
import { queryClient } from "@/lib/query-client";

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
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <AuthGate />
      </AuthProvider>
    </QueryClientProvider>
  );
}
