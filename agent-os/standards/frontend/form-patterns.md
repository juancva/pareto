# Form Patterns: react-hook-form + Zod

Client validation is UX. Server validation is security. Never skip server validation.

## Schema = single source of truth

Define the Zod schema once. TypeScript type derived from it — no separate interface.

```ts
// schemas/profile.ts — shared between client form and server action
import { z } from 'zod'

export const profileSchema = z.object({
  displayName: z.string().min(2, 'At least 2 characters').max(50).trim(),
  email: z.string().email('Invalid email'),
  bio: z.string().max(500, 'Max 500 characters').optional(),
})

export type ProfileFormData = z.infer<typeof profileSchema>
```

## Form component pattern

```tsx
'use client'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { profileSchema, type ProfileFormData } from '@/schemas/profile'

export function ProfileForm() {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ProfileFormData>({
    resolver: zodResolver(profileSchema),
  })

  async function onSubmit(data: ProfileFormData) {
    const result = await updateProfile(data)
    if (result.error) {
      // handle server error
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <div>
        <Label htmlFor="displayName">Name</Label>
        <Input id="displayName" {...register('displayName')} />
        {errors.displayName && (
          <p className="text-sm text-destructive">{errors.displayName.message}</p>
        )}
      </div>
      <Button type="submit" disabled={isSubmitting}>
        {isSubmitting ? 'Saving...' : 'Save'}
      </Button>
    </form>
  )
}
```

## Reuse schema in Server Action

```ts
'use server'
import { profileSchema } from '@/schemas/profile'

export async function updateProfile(input: unknown) {
  const parsed = profileSchema.safeParse(input)
  if (!parsed.success) {
    return { error: parsed.error.flatten().fieldErrors }
  }
  const { displayName, email, bio } = parsed.data
  // ... save to DB
}
```

## Error display

```tsx
// Field-level — accessible
<Input
  {...form.register('name')}
  aria-invalid={!!form.formState.errors.name}
  aria-describedby={form.formState.errors.name ? 'name-error' : undefined}
/>
{form.formState.errors.name && (
  <p id="name-error" className="text-sm text-destructive mt-1" role="alert">
    {form.formState.errors.name.message}
  </p>
)}

// Server errors mapped to form fields
const mutation = useMutation({
  mutationFn: createProduct,
  onError: (error) => {
    if (error.field) {
      form.setError(error.field, { message: error.message });
    } else {
      form.setError('root', { message: error.message });
    }
  },
  onSuccess: () => {
    queryClient.invalidateQueries({ queryKey: ['products'] });
    onClose();
  },
});
```

| Error type | Display |
|------------|---------|
| Field validation (email format) | Inline below the field |
| Server rejection (email taken) | Inline below field + toast |
| General form error (network) | Toast notification |
| Multiple errors | Inline each field + summary count |

## Password confirmation

```ts
export const signupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  confirmPassword: z.string(),
}).refine(
  (data) => data.password === data.confirmPassword,
  { message: "Passwords don't match", path: ['confirmPassword'] }
)
```

## Multi-step forms

```tsx
const [step, setStep] = useState(1);
const form = useForm<FullFormData>({ resolver: zodResolver(fullSchema), mode: 'onTouched' });

const handleNext = async () => {
  const isValid = await form.trigger(stepFields[step]);
  if (isValid) setStep(step + 1);
};
```

## Async field validation

```tsx
const emailField = form.watch('email');
const { data: emailExists } = useQuery({
  queryKey: ['email-check', emailField],
  queryFn: () => checkEmailExists(emailField),
  enabled: !!emailField && emailField.includes('@'),
  staleTime: 30_000,
});
```

## Rules

- **Schema in `schemas/`** — shared between client form and server action
- **Never duplicate validation** — define once in Zod schema
- **`aria-invalid` + `aria-describedby`** — accessible error display
- **`shouldFocusError: true`** — auto-focus first invalid field
- **Disable submit while pending** — prevent double submissions
- **Trim strings** — `z.string().trim()` to prevent whitespace-only inputs
- **Close on success** — invalidate queries + close sheet/modal
- **Use `react-hook-form`** for 3+ fields, `useActionState` for simple 1-2 field forms
- See also: `react-19-forms` for useActionState, useFormStatus, useOptimistic
- See also: `mutation-validation` for the 80/20 validation principle
- See also: `modal-sheet-drawer-patterns` for forms inside Sheets
- See also: `accessibility-baseline` for general form a11y
