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
}

function NameField({ name, label, isRequired, readOnly }: NameFieldProps) {
  const { control } = useFormContext<Names>();
  const { field, fieldState } = useController({ control, name });
  return (
    <TextField
      id={`user-${name}`}
      label={label}
      error={fieldState.error?.message}
      aria-required={isRequired}
      readOnly={readOnly}
      {...field}
    />
  );
}

interface NameFieldsProps {
  isFirstNameRequired?: boolean;
  isLastNameRequired?: boolean;
  readOnly?: boolean;
}

export function NameFields({
  isFirstNameRequired = false,
  isLastNameRequired = false,
  readOnly,
}: NameFieldsProps) {
  return (
    <div className="grid items-start gap-4 sm:grid-cols-2">
      <NameField
        name="firstName"
        label="First name"
        isRequired={isFirstNameRequired}
        readOnly={readOnly}
      />
      <NameField
        name="lastName"
        label="Last name"
        isRequired={isLastNameRequired}
        readOnly={readOnly}
      />
    </div>
  );
}
