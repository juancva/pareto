import { useController, useFormContext } from "react-hook-form";

import { TextField } from "@/components/text-field";

interface Names {
  firstName: string;
  lastName: string;
}

interface NameFieldProps {
  name: keyof Names;
  label: string;
  isRequired: boolean;
  readOnly?: boolean;
  autoComplete?: string;
}

function NameField({ name, label, isRequired, readOnly, autoComplete }: NameFieldProps) {
  const { control } = useFormContext<Names>();
  const { field, fieldState } = useController({ control, name });
  return (
    <TextField
      id={`user-${name}`}
      label={label}
      error={fieldState.error?.message}
      aria-required={isRequired}
      readOnly={readOnly}
      autoComplete={autoComplete}
      {...field}
    />
  );
}

interface NameFieldsProps {
  isFirstNameRequired?: boolean;
  isLastNameRequired?: boolean;
  readOnly?: boolean;
  isOwnName?: boolean;
}

export function NameFields({
  isFirstNameRequired = false,
  isLastNameRequired = false,
  readOnly,
  isOwnName = false,
}: NameFieldsProps) {
  return (
    <div className="grid items-start gap-4 sm:grid-cols-2">
      <NameField
        name="firstName"
        label="First name"
        isRequired={isFirstNameRequired}
        readOnly={readOnly}
        autoComplete={isOwnName ? "given-name" : "off"}
      />
      <NameField
        name="lastName"
        label="Last name"
        isRequired={isLastNameRequired}
        readOnly={readOnly}
        autoComplete={isOwnName ? "family-name" : "off"}
      />
    </div>
  );
}
