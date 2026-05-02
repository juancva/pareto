# Form Patterns: react-hook-form + Zod

Client validation is UX. Server validation is security. Never skip server validation.

## Which pattern to use

- **1-2 simple fields:** `useActionState` (see `react-19-forms` standard)
- **3+ fields, simple layout:** `useForm` + `register` (pattern below)
- **3+ fields, shadcn layout:** `useForm` + `Controller` + `FieldGroup` + `Field` (see "shadcn/ui field components" section below)

## Schema = single source of truth

Define the Zod schema once. TypeScript type derived from it — no separate interface.

```ts
// schemas/profile.ts — shared between client form and server action
import { z } from "zod";

export const profileSchema = z.object({
  displayName: z.string().min(2, "At least 2 characters").max(50).trim(),
  email: z.string().email("Invalid email"),
  bio: z.string().max(500, "Max 500 characters").optional(),
});

export type ProfileFormData = z.infer<typeof profileSchema>;
```

## Form component pattern

```tsx
"use client";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { profileSchema, type ProfileFormData } from "@/schemas/profile";

export function ProfileForm() {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ProfileFormData>({
    resolver: zodResolver(profileSchema),
  });

  async function onSubmit(data: ProfileFormData) {
    const result = await updateProfile(data);
    if (result.error) {
      // handle server error
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <div>
        <Label htmlFor="displayName">Name</Label>
        <Input id="displayName" {...register("displayName")} />
        {errors.displayName && (
          <p className="text-destructive text-sm">{errors.displayName.message}</p>
        )}
      </div>
      <Button type="submit" disabled={isSubmitting}>
        {isSubmitting && <Spinner data-icon="inline-start" />}
        {isSubmitting ? "Saving..." : "Save"}
      </Button>
    </form>
  );
}
```

## Reuse schema in Server Action

```ts
"use server";
import { profileSchema } from "@/schemas/profile";

export async function updateProfile(input: unknown) {
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.flatten().fieldErrors };
  }
  const { displayName, email, bio } = parsed.data;
  // ... save to DB
}
```

## Error display

```tsx
// Field-level — accessible
<Input
  {...form.register("name")}
  aria-invalid={!!form.formState.errors.name}
  aria-describedby={form.formState.errors.name ? "name-error" : undefined}
/>;
{
  form.formState.errors.name && (
    <p id="name-error" className="text-destructive mt-1 text-sm" role="alert">
      {form.formState.errors.name.message}
    </p>
  );
}

// Server errors mapped to form fields
const mutation = useMutation({
  mutationFn: createProduct,
  onError: (error) => {
    if (error.field) {
      form.setError(error.field, { message: error.message });
    } else {
      form.setError("root", { message: error.message });
    }
  },
  onSuccess: () => {
    queryClient.invalidateQueries({ queryKey: ["products"] });
    onClose();
  },
});
```

| Error type                      | Display                           |
| ------------------------------- | --------------------------------- |
| Field validation (email format) | Inline below the field            |
| Server rejection (email taken)  | Inline below field + toast        |
| General form error (network)    | Toast notification                |
| Multiple errors                 | Inline each field + summary count |

## Password confirmation

```ts
export const signupSchema = z
  .object({
    email: z.string().email(),
    password: z.string().min(8),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords don't match",
    path: ["confirmPassword"],
  });
```

## Multi-step forms

```tsx
const [step, setStep] = useState(1);
const form = useForm<FullFormData>({ resolver: zodResolver(fullSchema), mode: "onTouched" });

const handleNext = async () => {
  const isValid = await form.trigger(stepFields[step]);
  if (isValid) setStep(step + 1);
};
```

## Async field validation

```tsx
const emailField = form.watch("email");
const { data: emailExists } = useQuery({
  queryKey: ["email-check", emailField],
  queryFn: () => checkEmailExists(emailField),
  enabled: !!emailField && emailField.includes("@"),
  staleTime: 30_000,
});
```

## shadcn/ui field components (preferred layout)

When the project has shadcn/ui installed, use `FieldGroup` + `Field` instead of raw divs. This is enforced by the shadcn skill (`rules/forms.md`).

```tsx
import { Controller } from "react-hook-form";

<FieldGroup>
  <Controller
    name="email"
    control={form.control}
    render={({ field, fieldState }) => (
      <Field data-invalid={fieldState.invalid}>
        <FieldLabel htmlFor={field.name}>Email</FieldLabel>
        <Input {...field} id={field.name} aria-invalid={fieldState.invalid} />
        {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
      </Field>
    )}
  />
</FieldGroup>;
```

Key patterns:

- `data-invalid` on `Field`, `aria-invalid` on the control (dual attribute pattern)
- `data-disabled` on `Field`, `disabled` on the control
- `FieldSet` + `FieldLegend` for grouping related checkboxes/radios
- `InputGroup` + `InputGroupInput` for inputs with addons (never raw `Input` inside `InputGroup`)
- `ToggleGroup` for 2-7 option sets (never loop `Button` with manual active state)

Available form controls: Input, Textarea, Select, Combobox, NativeSelect, Checkbox, RadioGroup, Switch, InputOTP, Slider.

## Dynamic array fields

```tsx
const { fields, append, remove } = useFieldArray({ control: form.control, name: 'emails' })

// Use field.id as React key (not index, not field value)
{fields.map((field, index) => (
  <div key={field.id}>
    <Controller name={`emails.${index}.address`} control={form.control} render={...} />
    <Button onClick={() => remove(index)}>Remove</Button>
  </div>
))}
```

## Validation modes

| Mode        | Trigger                    | When to use                                          |
| ----------- | -------------------------- | ---------------------------------------------------- |
| `onTouched` | First blur, then on change | **Default for auth and user-facing forms (3+ fields)** |
| `onSubmit`  | On form submit only        | Wizards, multi-step, simple 1-2 field forms          |
| `onChange`  | Every keystroke            | Real-time validation (search, filters)               |
| `onBlur`    | On focus loss              | Conservative validation (rarely needed)              |

### Recommended defaults by form type

| Form type                        | Mode        | Why                                                    |
| -------------------------------- | ----------- | ------------------------------------------------------ |
| Auth (login, sign-up, reset)     | `onTouched` | No errors while typing; feedback on blur               |
| Settings/account forms           | `onTouched` | Same UX: validate on blur, then live after touched      |
| Search/filter inputs             | `onChange`   | Real-time feedback expected                            |
| Multi-step wizards               | `onSubmit`  | Validate per step via `form.trigger()`                 |
| Simple 1-2 field forms           | `onSubmit`  | Default RHF behavior is sufficient                     |

### Submit button disabled pattern

| Pattern                              | When to use                                           |
| ------------------------------------ | ----------------------------------------------------- |
| `disabled={isSubmitting}`            | Standard default (most forms)                         |
| `disabled={isSubmitting \|\| !isValid}` | Auth forms: prevents submit of obviously invalid form; compatible with `onTouched` (button starts disabled because empty fields fail Zod, enables progressively as fields are completed) |

## Rules

- **Schema in `schemas/`** — shared between client form and server action
- **Never duplicate validation** — define once in Zod schema
- **`aria-invalid` + `aria-describedby`** — accessible error display
- **`shouldFocusError: true`** — auto-focus first invalid field
- **Disable submit while pending** — prevent double submissions
- **Trim strings** — `z.string().trim()` to prevent whitespace-only inputs
- **Close on success** — invalidate queries + close sheet/modal
- **Use `react-hook-form`** for 3+ fields, `useActionState` for simple 1-2 field forms
- **Use `FieldGroup` + `Field`** for form layout (not raw divs with `space-y-*`)
- **Use `gap-*`** for spacing (not `space-y-*` or `space-x-*`)
- See also: `react-19-forms` for useActionState, useFormStatus, useOptimistic
- See also: `mutation-validation` for the 80/20 validation principle
- See also: `modal-sheet-drawer-patterns` for forms inside Sheets
- See also: `accessibility-baseline` for general form a11y
- See also: shadcn skill `rules/forms.md` for component-level patterns
