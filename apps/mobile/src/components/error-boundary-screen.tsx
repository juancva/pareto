/**
 * Shared ErrorBoundary screen for Expo Router layouts.
 *
 * Used by root `_layout.tsx` and `(app)/_layout.tsx` (and any future group layout)
 * to render a recoverable error state. Normalizes non-Error throws, caps retries,
 * and hides raw error messages outside __DEV__ so production users don't see
 * internal details.
 *
 * Standards:
 * - frontend/expo-router-error-boundaries
 * - frontend/mobile-observability
 */
import { Link } from "expo-router";
import React, { useEffect, useState } from "react";
import { Pressable, View } from "react-native";

import { Text } from "@/components/ui/text";
import { reportError } from "@/lib/observability";

const MAX_RETRIES = 3;

export type ErrorBoundaryScreenProps = {
  error: unknown;
  retry: () => void;
  /** Stable identifier for the boundary location (e.g. "root", "(app)"). */
  boundary: string;
};

function normalizeError(value: unknown): Error {
  if (value instanceof Error) return value;
  if (typeof value === "string") return new Error(value);
  try {
    return new Error(JSON.stringify(value));
  } catch {
    return new Error("Unknown error");
  }
}

export function ErrorBoundaryScreen({
  error,
  retry,
  boundary,
}: ErrorBoundaryScreenProps) {
  const normalized = normalizeError(error);
  const [retries, setRetries] = useState(0);
  const canRetry = retries < MAX_RETRIES;

  useEffect(() => {
    reportError(normalized, { boundary });
    // `boundary` is a stable string per call site; `normalized` is a new
    // reference each render but its message is what reportError consumes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [normalized.message, boundary]);

  const handleRetry = () => {
    if (!canRetry) return;
    setRetries((n) => n + 1);
    retry();
  };

  return (
    <View className="flex-1 items-center justify-center bg-background px-6">
      <Text className="mb-2 text-2xl font-semibold text-foreground">
        Something went wrong
      </Text>
      <Text className="mb-6 text-center text-base text-muted-foreground">
        {__DEV__
          ? normalized.message
          : "An unexpected error occurred. Please try again."}
      </Text>
      {canRetry ? (
        <Pressable
          onPress={handleRetry}
          className="mb-4 rounded-md bg-primary px-6 py-3"
          accessibilityRole="button"
          accessibilityLabel="Try again"
        >
          <Text className="text-base font-medium text-primary-foreground">
            Try again
          </Text>
        </Pressable>
      ) : (
        <Text className="mb-4 text-sm text-muted-foreground">
          Retry limit reached. Return home and try again.
        </Text>
      )}
      <Link href="/" className="text-base font-medium text-primary">
        Go to home screen
      </Link>
    </View>
  );
}
