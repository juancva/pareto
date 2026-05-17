import { useProfile } from "@pareto/hooks";
import { Stack, useRouter } from "expo-router";
import React, { useEffect, useRef } from "react";
import { ActivityIndicator, View } from "react-native";

import { ErrorBoundaryScreen, type ErrorBoundaryScreenProps } from "@/components/error-boundary-screen";

export function ErrorBoundary(props: Pick<ErrorBoundaryScreenProps, "error" | "retry">) {
  return <ErrorBoundaryScreen {...props} boundary="admin" />;
}

export default function AdminLayout() {
  const router = useRouter();
  const { data: profile, isLoading, isError } = useProfile();
  const isAdmin = profile?.appRole === "admin";
  const hasRedirected = useRef(false);

  // Server-side RLS already blocks non-admins from admin RPCs, but we also gate
  // the UI client-side so non-admins never see admin screens (avoids flashes
  // and reduces wasted network calls). On error, fail closed and bounce home.
  useEffect(() => {
    if (isLoading) return;
    if (hasRedirected.current) return;
    if (isError || !isAdmin) {
      hasRedirected.current = true;
      router.replace("/(app)");
    }
  }, [isLoading, isError, isAdmin, router]);

  if (isLoading || !isAdmin) {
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
