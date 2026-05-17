import { useProfile } from "@pareto/hooks";
import { Stack, useRouter } from "expo-router";
import React, { useEffect } from "react";
import { ActivityIndicator, View } from "react-native";

import { ErrorBoundaryScreen, type ErrorBoundaryScreenProps } from "@/components/error-boundary-screen";

export function ErrorBoundary(props: Pick<ErrorBoundaryScreenProps, "error" | "retry">) {
  return <ErrorBoundaryScreen {...props} boundary="admin" />;
}

export default function AdminLayout() {
  const router = useRouter();
  const { data: profile, isLoading, isError } = useProfile();
  const isAdmin = profile?.appRole === "admin";

  // Server-side RLS already blocks non-admins from admin RPCs, but we also gate
  // the UI client-side so non-admins never see admin screens (avoids flashes
  // and reduces wasted network calls). On error, fail closed and bounce home.
  // router.replace is idempotent on identical paths, so a guard ref is unnecessary;
  // re-firing on role changes (e.g. sign-out + sign-in as a different role within
  // the same mounted layout) is the desired behavior.
  useEffect(() => {
    if (isLoading) return;
    if (isError || !isAdmin) {
      router.replace("/(app)");
    }
  }, [isLoading, isError, isAdmin, router]);

  if (isLoading || isError || !isAdmin) {
    return (
      <View
        className="flex-1 items-center justify-center bg-background"
        accessibilityRole="progressbar"
        accessibilityLabel="Checking admin access"
      >
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <Stack
      screenOptions={{
        headerShown: true,
        headerBackTitle: "Back",
      }}
    >
      <Stack.Screen name="dashboard" options={{ title: "Dashboard" }} />
      <Stack.Screen name="users" options={{ title: "Users" }} />
      <Stack.Screen name="audit-logs" options={{ title: "Audit logs" }} />
      <Stack.Screen name="settings" options={{ title: "Settings" }} />
    </Stack>
  );
}
