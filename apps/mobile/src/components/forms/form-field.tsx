/**
 * FormField: composition wrapper for a labeled form input.
 *
 * Margin-free: consumer uses parent `flex-col gap-*` to space multiple fields.
 * Children are the input control (Input, Pressable, etc.) plus optional FormError.
 *
 * A11y: the label is linked to the first child input via nativeID +
 * accessibilityLabelledBy so screen readers announce the label when the field
 * receives focus.
 */
import React from "react";
import { View } from "react-native";

import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";

type FormFieldProps = {
  label: string;
  children: React.ReactNode;
  className?: string;
};

let formFieldIdCounter = 0;
function useFormFieldId(): string {
  const ref = React.useRef<string | null>(null);
  if (ref.current === null) {
    formFieldIdCounter += 1;
    ref.current = `form-field-label-${formFieldIdCounter}`;
  }
  return ref.current;
}

export function FormField({ label, children, className }: FormFieldProps) {
  const labelId = useFormFieldId();

  // Inject accessibilityLabelledBy on the first child element so screen readers
  // announce the label when the input receives focus.
  let injected = false;
  const decoratedChildren = React.Children.map(children, (child) => {
    if (injected || !React.isValidElement(child)) return child;
    injected = true;
    return React.cloneElement(child as React.ReactElement<{ accessibilityLabelledBy?: string }>, {
      accessibilityLabelledBy: labelId,
    });
  });

  return (
    <View className={cn("flex flex-col gap-1.5", className)}>
      <Text nativeID={labelId} className="text-sm font-medium text-foreground">
        {label}
      </Text>
      {decoratedChildren}
    </View>
  );
}
