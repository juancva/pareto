/**
 * FormField: composition wrapper for a labeled form input.
 *
 * Margin-free: consumer uses parent `flex-col gap-*` to space multiple fields.
 * Children are the input control (Input, Pressable, etc.) plus optional FormError.
 */
import React from "react";
import { View } from "react-native";

import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";

type FormFieldProps = {
  label: string;
  htmlFor?: string;
  children: React.ReactNode;
  className?: string;
};

export function FormField({ label, children, className }: FormFieldProps) {
  return (
    <View className={cn("flex flex-col gap-1.5", className)}>
      <Text className="text-sm font-medium text-foreground">{label}</Text>
      {children}
    </View>
  );
}
