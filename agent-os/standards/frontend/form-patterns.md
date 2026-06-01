# Form Patterns

Client validation is UX. Server validation is security. Both consume the same Zod schema. Never skip server validation.

## Which pattern to use

| Scenario | Pattern |
|----------|---------|
| 1-2 simple fields, Server Action available | `useActionState` (see "useActionState" below) |
| 3+ fields, simple layout | `useForm` + `register` |
| 3+ fields, shadcn layout | `useForm` + `Controller` + `FieldGroup` + `Field` |
| Submit button needing pending state | `useFormStatus` (child of `<form>`) |
| Toggle / like / delete with instant feedback | `useOptimistic` |
| Complex form with many fields and validation | `useForm` + `zodResolver` |

## Validation flow

```
Client (Zod)  ──>  Submit  ──>  Server (Zod + DB constraints)
     │                                │
     ├─ invalid? → inline errors      ├─ invalid? → field errors + toast
     └─ valid? → disable button       └─ valid? → success callback
```

## Schema = single source of truth

Define the Zod schema once in `schemas/`. Reuse in client form AND server action/RPC. TypeScript type derived from it — no separate interface.

```ts
// schemas/profile.ts — single source of truth
import { z } from "zod";

export const profileSchema = z.object({
  displayName: z.string().min(2, "At least 2 characters").max(50).trim(),
  email: z.string().email("Invalid email"),
  bio: z.string().max(500, "Max 500 characters").optional(),
});

export type ProfileFormData = z.infer<typeof profileSchema>;
```

## Pattern: react-hook-form + Zod (3+ fields)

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

## Pattern: useActionState (React 19, 1-2 fields with Server Action)

Manages the full lifecycle of a Server Action call (pending, result, error). Replaces manual `isLoading` + `error` state. Reuse the same Zod schema for server-side parsing.

```tsx
"use client";
import { useActionState } from "react";
import { updateProfileAction } from "@/actions/profile";

export function ProfileForm() {
  const [state, formAction, isPending] = useActionState(
    updateProfileAction,
    { error: null, success: false }
  );

  return (
    <form action={formAction}>
      <input name="displayName" required />
      {state.error && <p className="text-destructive text-sm">{state.error}</p>}
      <Button type="submit" disabled={isPending}>
        {isPending ? "Saving..." : "Save"}
      </Button>
    </form>
  );
}
```

```ts
"use server";
import { profileSchema } from "@/schemas/profile";

export async function updateProfileAction(prevState: unknown, formData: FormData) {
  const parsed = profileSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.flatten().fieldErrors, success: false };
  }
  // ... save to DB
  return { error: null, success: true };
}
```

Note: `useFormState` from `react-dom` is deprecated in React 19. Use `useActionState` from `react`.

## Pattern: useFormStatus (submit button child of `<form>`)

Reads the pending state of the nearest parent `<form>`. Must be in a **child** component, not the form component itself.

```tsx
"use client";
import { useFormStatus } from "react-dom";

function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending}>
      {pending ? "Saving..." : label}
    </Button>
  );
}

function MyForm() {
  return (
    <form action={myServerAction}>
      <input name="email" />
      <SubmitButton label="Subscribe" />
    </form>
  );
}
```

## Pattern: useOptimistic (instant UI before server confirms)

Show the result immediately while the server processes. React rolls back automatically if the action fails.

Only use when: operation is reversible, rollback is guaranteed on failure, optimistic update is simple (adding/removing an item).

```tsx
"use client";
import { useOptimistic, useTransition } from "react";
import { toggleLikeAction } from "@/actions/posts";

export function LikeButton({ postId, initialLiked }: { postId: string; initialLiked: boolean }) {
  const [optimisticLiked, setOptimisticLiked] = useOptimistic(initialLiked);
  const [, startTransition] = useTransition();

  return (
    <button
      onClick={() => {
        startTransition(async () => {
          setOptimisticLiked(!optimisticLiked);
          await toggleLikeAction(postId);
        });
      }}
    >
      {optimisticLiked ? "Liked" : "Like"}
    </button>
  );
}
```

## Reuse schema in classic Server Action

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

| Error type                          | Display                                  |
| ----------------------------------- | ---------------------------------------- |
| Field validation (format, length)   | Inline below the field                   |
| Server rejection (email taken)      | Inline below field + toast               |
| General form error (network)        | Toast only                               |
| Auth error (session expired)        | Toast + redirect                         |
| Multiple errors                     | Inline each field + summary count        |

## Submit button states

```
Default  ─>  Submitting (disabled + "Saving...")  ─>  Error (re-enable)
                                                   ─>  Success (close/reset)
```

Equivalent disabled state across patterns:

```tsx
// react-hook-form
<Button type="submit" disabled={isSubmitting}>{isSubmitting ? "Saving..." : "Save"}</Button>

// useActionState
<Button type="submit" disabled={isPending}>{isPending ? "Saving..." : "Save"}</Button>

// useMutation (React Query)
<Button type="submit" disabled={mutation.isPending}>{mutation.isPending ? "Saving..." : "Save"}</Button>
```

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

Validate current step fields before advancing. Never let the user skip to step 3 with invalid step 1.

```tsx
const [step, setStep] = useState(1);
const form = useForm<FullFormData>({ resolver: zodResolver(fullSchema), mode: "onTouched" });

const stepFields: Record<number, (keyof FullFormData)[]> = {
  1: ["name", "email"],
  2: ["address", "city"],
  3: ["cardNumber"],
};

const handleNext = async () => {
  const isValid = await form.trigger(stepFields[step]);
  if (isValid) setStep(step + 1);
};
```

## Async field validation

For checks that need a server round-trip (e.g., "is this email taken?"):

```tsx
const emailField = form.watch("email");
const { data: emailExists } = useQuery({
  queryKey: ["email-check", emailField],
  queryFn: () => checkEmailExists(emailField),
  enabled: !!emailField && emailField.includes("@"),
  staleTime: 30_000,
});

{emailExists && (
  <p className="text-warning mt-1 text-sm">This email is already registered</p>
)}
```

## shadcn/ui field components (preferred layout)

When the project has shadcn/ui installed, use `FieldGroup` + `Field` instead of raw divs. Enforced by the shadcn skill (`rules/forms.md`).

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

## Required field indicators (MANDATORY)

Users must know a field is mandatory BEFORE submitting, not only after a validation error. Two separate concerns: the PROGRAMMATIC signal (always) and the VISUAL indicator (mark the minority).

Why: a hidden required rule (required in the Zod schema, nothing in the UI says so) surfaces only as a post-submit error like "Last name must be at least 2 characters". That is a WCAG expectation (indicate required fields) and basic usability.

### 1. Programmatic indicator (ALWAYS, every required field)

Every required control MUST carry `aria-required="true"` (or the HTML `required` attribute), regardless of any visual treatment. Screen readers announce "required" from this, not from a visual asterisk. Never skip it, even on all-required forms where you show no visual marker.

Derive "required" from the schema, not by hand: a field is required iff its Zod schema is NOT `.optional()`. Schema is SSoT (see the section above). A control marked required in the UI but `.optional()` in the schema (or vice versa) is a bug.

### 2. Visual indicator: MARK THE MINORITY (NN/g rule)

Do NOT blindly asterisk every required field. If everything carries `*`, the marker communicates nothing (pure noise). Mark whichever set is smaller:

| Form composition | Visual treatment |
|---|---|
| Mostly OPTIONAL fields | Mark each REQUIRED field with ` *` |
| All / mostly REQUIRED fields | Do NOT asterisk each. Put one line "All fields are required" above the form, and mark the few OPTIONAL ones with "(optional)" |
| Short, universally-understood form (login = email + password) | No per-field visual marker needed (users know both are required). `aria-required` still set per #1 |
| Multi-step form | Apply the same minority rule PER visible step (each step is its own form). Being multi-step does not change the principle |

### Pattern (the asterisk case)

```tsx
// Visible "*" is aria-hidden (decorative); the control carries aria-required.
<FieldLabel htmlFor={field.name}>
  Last name
  <span aria-hidden="true" className="text-muted-foreground"> *</span>
</FieldLabel>
<Input {...field} id={field.name} aria-required="true" aria-invalid={fieldState.invalid} />
```

Rules:

- Color of the `*`: semantic token (`text-muted-foreground` or `text-destructive`), never hardcoded.
- The `*` is `aria-hidden`; the control carries `aria-required`. Never rely on the visual `*` alone for a11y.
- Prefer extending the shared `FieldLabel` / `Label` with a `required?: boolean` prop that renders the asterisk AND can be wired to `aria-required`, so every form is consistent instead of per-field markup. The form decides per-field whether to pass `required` based on the minority rule above.
- Concrete calls: login + signup (all required) -> no per-field `*`, `aria-required` on each; a mixed form (e.g. profile with optional bio) -> `*` on the required ones.

Source: Nielsen Norman Group "Marking Required Fields in Forms" (mark the minority); GOV.UK Design System (avoid asterisks, state requirements in context).

## Dynamic array fields

```tsx
const { fields, append, remove } = useFieldArray({ control: form.control, name: "emails" });

{fields.map((field, index) => (
  <div key={field.id}>
    <Controller name={`emails.${index}.address`} control={form.control} render={...} />
    <Button onClick={() => remove(index)}>Remove</Button>
  </div>
))}
```

Use `field.id` as React key (not `index`, not the field value).

## Validation modes

| Mode        | Trigger                    | When to use                                            |
| ----------- | -------------------------- | ------------------------------------------------------ |
| `onTouched` | First blur, then on change | **Default for auth and user-facing forms (3+ fields)** |
| `onSubmit`  | On form submit only        | Wizards, multi-step, simple 1-2 field forms            |
| `onChange`  | Every keystroke            | Real-time validation (search, filters)                 |
| `onBlur`    | On focus loss              | Conservative validation (rarely needed)                |

### Recommended defaults by form type

| Form type                        | Mode        | Why                                                    |
| -------------------------------- | ----------- | ------------------------------------------------------ |
| Auth (login, sign-up, reset)     | `onTouched` | No errors while typing; feedback on blur               |
| Settings/account forms           | `onTouched` | Validate on blur, then live after touched              |
| Search/filter inputs             | `onChange`  | Real-time feedback expected                            |
| Multi-step wizards               | `onSubmit`  | Validate per step via `form.trigger()`                 |
| Simple 1-2 field forms           | `onSubmit`  | Default RHF behavior is sufficient                     |

### Submit button disabled pattern

| Pattern                                 | When to use                                                                                                                                                                                |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `disabled={isSubmitting}`               | Standard default (most forms)                                                                                                                                                              |
| `disabled={isSubmitting \|\| !isValid}` | Auth forms: prevents submit of obviously invalid form; compatible with `onTouched` (button starts disabled because empty fields fail Zod, enables progressively as fields are completed)   |

## Field persistence model

All edits (text, selects, AND file/avatar inputs) inside a form with a Save button MUST be staged in
local state and persisted only in `onSubmit`. Never persist a sub-field on `onChange` or `onSelect`.

| Control type | Persist when | Example |
|---|---|---|
| Text input, select, radio | `onSubmit` | firstName, role |
| File / avatar input | `onSubmit` — includes bytes-to-Storage upload | avatar photo |
| Preference toggle (no Save button) | `onChange` — immediate, intentional | theme, notifications |

**File inputs: defer BOTH the bytes upload AND the DB write until `onSubmit`.**

If the storage path is a stable upsert (same path per user, `upsert: true`), uploading bytes on
`onSelect` overwrites the existing file even when the user cancels. Defer the upload to avoid
orphaned overwrites on cancel.

Implementation pattern (avatar in a profile form):
1. `AvatarUploader` validates client-side (size, MIME), generates a local `URL.createObjectURL(file)`
   for preview, and emits the `File` via `onFileStaged(file)` or signals `onAvatarRemoved()`.
2. Parent holds `stagedAvatarFile: File | null` and `avatarRemoved: boolean` in local state.
3. On `onSubmit`: if `stagedAvatarFile`, call `uploadAvatar(file, userId)` to get the path; then
   include `avatarUrl: path` (or `avatarUrl: null` if removed) in the single profile mutation.
4. On submit failure (upload error OR mutation error): abort the whole submit; preserve staged state
   so the user can retry without re-selecting the file.
5. After `onSuccess`: clear staged state + call `resetDirty()` for text fields.

**Dirty gating:** `Save` SHOULD be disabled when no fields are dirty (text or avatar).
Derive: `const isDirty = textField.isDirty || stagedAvatarFile !== null || avatarRemoved`.

**Exception (preference toggles):** Controls with no Save button (theme, notification toggles) may
persist immediately via `onChange`. Document the exception with a comment citing this rule.

Cross-ref: `supabase/storage-and-images.md` (stable-path avatar pattern), `use-server-synced-field`
(dirty-flag pattern for text fields), ADR-0120 (decision record for this model).

## Rules

- **Schema in `schemas/`** — shared between client form and server action/RPC
- **Never duplicate validation** — one Zod schema, two consumers (client + server)
- **`aria-invalid` + `aria-describedby`** — accessible error display on every field with potential errors
- **`shouldFocusError: true`** — auto-focus first invalid field
- **Disable submit while pending** — prevent double submissions
- **Trim strings** — `z.string().trim()` to prevent whitespace-only inputs
- **Toast for server errors** — never show raw SDK errors to users
- **Close on success** — invalidate queries + close sheet/modal
- **Use `react-hook-form`** for 3+ fields, `useActionState` for simple 1-2 field forms with Server Actions
- **Use `FieldGroup` + `Field`** for form layout (not raw divs with `space-y-*`)
- **Use `gap-*`** for spacing (not `space-y-*` or `space-x-*`)
- **Validate step before advancing** in multi-step forms
- **Async validation with staleTime** — avoid re-checking on every keystroke
- See also: `form-handler-guard` for handler-level `isLoading` guard (Enter-key bypass)
- See also: `mutation-validation` for the 80/20 validation principle
- See also: `modal-sheet-drawer-patterns` for forms inside Sheets
- See also: `accessibility-baseline` for general form a11y
- See also: shadcn skill `rules/forms.md` for component-level patterns
