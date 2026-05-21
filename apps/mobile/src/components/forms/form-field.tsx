/**
 * FormField: composition wrapper for a labeled form input.
 *
 * Margin-free: consumer uses parent `flex-col gap-*` to space multiple fields.
 * Children are the input control (Input, Pressable, etc.) plus optional FormError.
 *
 * A11y: the label is linked to the input via nativeID + accessibilityLabelledBy.
 * Wrapped inputs (inside their own View) read the label id from FormFieldContext
 * via useFormFieldLabelId() so wrapping does not break the label linkage.
 */
import React from "react";
import { View } from "react-native";

import { Text } from "@/components/ui/text";
import { cn } from "@pareto/utils";

type FormFieldProps = {
  label: string;
  children: React.ReactNode;
  className?: string;
};

const FormFieldContext = React.createContext<string | null>(null);

/**
 * Inputs that do not receive accessibilityLabelledBy via props can read the
 * label id from context, so wrapper views no longer break a11y linkage.
 */
export function useFormFieldLabelId(): string | null {
  return React.useContext(FormFieldContext);
}

export function FormField({ label, children, className }: FormFieldProps) {
  const reactId = React.useId();
  const labelId = `form-field-label-${reactId}`;

  return (
    <FormFieldContext.Provider value={labelId}>
      <View className={cn("flex flex-col gap-1.5", className)}>
        <Text nativeID={labelId} className="text-sm font-medium text-foreground">
          {label}
        </Text>
        {children}
      </View>
    </FormFieldContext.Provider>
  );
}
