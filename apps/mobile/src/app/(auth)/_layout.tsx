import { Stack } from "expo-router";
import React from "react";

import { ErrorBoundaryScreen } from "@/components/error-boundary-screen";

export function ErrorBoundary(props: { error: Error; retry: () => void }) {
  return <ErrorBoundaryScreen {...props} boundary="(auth)" />;
}

export default function AuthLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
      }}
    />
  );
}
