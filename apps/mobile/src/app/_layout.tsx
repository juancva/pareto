/**
 * Root layout for Pareto mobile.
 *
 * Provides: AuthProvider, QueryClientProvider, theme, splash screen.
 * Navigation structure: (auth) for login/signup, (app) for authenticated screens.
 */
import "../global.css";

import { setErrorReporter } from "@pareto/db/errors";
import { QueryClientProvider } from "@tanstack/react-query";
import { Slot, useRouter, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import React, { useEffect } from "react";

import {
  ErrorBoundaryScreen,
  type ErrorBoundaryScreenProps,
} from "@/components/error-boundary-screen";
import { AuthProvider, useAuth } from "@/lib/auth-context";
import "@/lib/env"; // Validate EXPO_PUBLIC_* env vars at startup (fail-fast)
import { reportError } from "@/lib/observability";
import {
  queryClient,
  setupQueryClientBridges,
  setupQueryPersistence,
} from "@/lib/query-client";

// Route @pareto/db unexpected errors through the mobile observability shim
// so the SecureStore degradation paths in packages/db/src/client.native.ts
// reach the platform crash reporter (today: console; Phase 6+: posthog-react-native).
// Idempotent: module-level call runs once per JS bundle. Mirrors the contract
// promised in ADR-0090's reportError section.
setErrorReporter(reportError);

/**
 * Root ErrorBoundary. Expo Router calls this when a render error bubbles
 * up to the root layout. Required by the expo-router-error-boundaries standard.
 */
export function ErrorBoundary(
  props: Omit<ErrorBoundaryScreenProps, "boundary">,
) {
  return <ErrorBoundaryScreen {...props} boundary="root" />;
}

// Keep splash screen visible while we check auth
SplashScreen.preventAutoHideAsync();

function AuthGate() {
  const { session, isLoading } = useAuth();
  // Widen to string[] so segments[n>0] is type-safe. Expo Router's default
  // RouteSegments<Route> collapses to [string] when typed routes are not
  // generated, which silently broke the OAuth callback skip-guard below.
  const segments: readonly string[] = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;

    const inAuthGroup = segments[0] === "(auth)";
    // OAuth callback lives at app/(auth)/auth/callback.tsx, so segments there
    // are ["(auth)", "auth", "callback"]. Check the last segment so this stays
    // correct if the file is ever moved (e.g. back to (auth)/callback).
    const isCallback = segments[segments.length - 1] === "callback";

    if (!session && !inAuthGroup) {
      router.replace("/(auth)/login");
      // S1-S14: return before hideAsync so splash stays until navigation lands
      return;
    } else if (session && inAuthGroup && !isCallback) {
      // Skip redirect during OAuth callback to avoid racing with code exchange
      router.replace("/(app)");
      // S1-S14: return before hideAsync so splash stays until navigation lands
      return;
    }

    // Only hide splash when already on the correct route (no navigation pending)
    SplashScreen.hideAsync();
  }, [session, isLoading, segments, router]);

  // Render nothing while loading to prevent flash of wrong route
  if (isLoading) return null;

  return <Slot />;
}

export default function RootLayout() {
  useEffect(() => {
    // Wire persistence before bridges so the first query sees cached data.
    const unsubPersist = setupQueryPersistence();
    const unsubBridges = setupQueryClientBridges();
    return () => {
      unsubPersist();
      unsubBridges();
    };
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <AuthGate />
      </AuthProvider>
    </QueryClientProvider>
  );
}
