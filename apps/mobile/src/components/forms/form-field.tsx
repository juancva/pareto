/**
 * FormField: composition wrapper for a labeled form input.
 *
 * Margin-free: consumer uses parent `flex-col gap-*` to space multiple fields.
 * Children are the input control (Input, Pressable, etc.) plus optional FormError.
 *
 * A11y: the label is linked to the input via nativeID + accessibilityLabelledBy.
 * Wrapped inputs (inside their own View) read the label id from FormFieldContext
 * via useFormFieldLabelId() so wrapping does not break the label linkage.
 *
 * Required fields: pass `required` to set aria-required on the enclosed input
 * (read by FormInput via useFormFieldContext). Visual asterisk follows the
 * "mark the minority" rule — all-required forms (auth screens) omit the marker;
 * mixed forms render a ` *` Text node marked decorative so screen readers skip it.
 */
import React from "react";
import { View } from "react-native";

import { Text } from "@/components/ui/text";
import { cn } from "@pareto/utils";

type FormFieldProps = {
  label: string;
  /** Set on every input that maps to a non-optional Zod field. Wires aria-required
   *  programmatically. Visual asterisk only renders when showRequiredMarker=true
   *  (for mixed-required forms). Auth screens omit the marker per the minority rule. */
  required?: boolean;
  /** Render a visual " *" asterisk next to the label. Only use in mixed-required
   *  forms where optional fields exist. Never set on all-required forms (login,
   *  sign-up, forgot-password). */
  showRequiredMarker?: boolean;
  children: React.ReactNode;
  className?: string;
};

type FormFieldContextValue = {
  labelId: string;
  required: boolean;
};

const FormFieldContext = React.createContext<FormFieldContextValue>({
  labelId: "",
  required: false,
});

/**
 * Inputs that do not receive accessibilityLabelledBy via props can read the
 * label id from context, so wrapper views no longer break a11y linkage.
 */
export function useFormFieldLabelId(): string | null {
  const ctx = React.useContext(FormFieldContext);
  return ctx.labelId || null;
}

/**
 * Read both labelId and required from the enclosing FormField.
 * FormInput consumes this to forward aria-required to TextInput.
 */
export function useFormFieldContext(): FormFieldContextValue {
  return React.useContext(FormFieldContext);
}

export function FormField({
  label,
  required = false,
  showRequiredMarker = false,
  children,
  className,
}: FormFieldProps) {
  const reactId = React.useId();
  const labelId = `form-field-label-${reactId}`;

  return (
    <FormFieldContext.Provider value={{ labelId, required }}>
      <View className={cn("flex flex-col gap-1.5", className)}>
        <View className="flex flex-row items-center gap-0.5">
          <Text nativeID={labelId} className="text-sm font-medium text-foreground">
            {label}
          </Text>
          {showRequiredMarker && required && (
            // Decorative marker — hidden from screen readers (they rely on aria-required)
            <Text
              className="text-sm font-medium text-muted-foreground"
              importantForAccessibility="no-hide-descendants"
              aria-hidden
            >
              {" *"}
            </Text>
          )}
        </View>
        {children}
      </View>
    </FormFieldContext.Provider>
  );
}
