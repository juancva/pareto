/**
 * FormError: inline field error text. Margin-free.
 * Renders nothing when message is empty to avoid layout jank.
 */
import React from "react";

import { Text } from "@/components/ui/text";

export function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <Text className="text-sm text-destructive" accessibilityRole="alert">
      {message}
    </Text>
  );
}
