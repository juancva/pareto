# Form Submission Patterns

Client validation is UX. Server validation is security. Both use the same Zod schema.

## Validation Flow

```
Client (Zod)  ──>  Submit  ──>  Server (Zod + DB constraints)
     │                                │
     ├─ invalid? → inline errors      ├─ invalid? → field errors + toast
     └─ valid? → disable button       └─ valid? → success callback
```

## Shared Zod Schema

Define once in `schemas/`. Reuse in client form AND server action/RPC. TypeScript type derived from schema — no separate interface.

```ts
// schemas/profile.ts — single source of truth
import { z } from 'zod'

export const profileSchema = z.object({
  displayName: z.string().min(2, 'At least 2 characters').max(50).trim(),
  email: z.string().email('Invalid email'),
  bio: z.string().max(500, 'Max 500 characters').optional(),
})

export type ProfileFormData = z.infer<typeof profileSchema>
```

```ts
// Server Action reuses the same schema
'use server'
import { profileSchema } from '@/schemas/profile'

export async function updateProfileAction(prevState: unknown, formData: FormData) {
  const parsed = profileSchema.safeParse(Object.fromEntries(formData))
  if (!parsed.success) {
    return { error: parsed.error.flatten().fieldErrors, success: false }
  }
  // ... save to DB
  return { error: null, success: true }
}
```

## Error Display Decision Table

| Scenario | How to show | Example |
|----------|-------------|---------|
| Field validation (format, length) | Inline below field | "At least 2 characters" |
| Server rejection (email taken) | Inline below field + toast | "Email already registered" |
| General form error (network) | Toast only | "Something went wrong. Please try again." |
| Multiple field errors | Inline each + summary count | "3 fields need attention" |
| Auth error (session expired) | Toast + redirect | "Session expired. Please log in again." |

## Accessible Error Display

```tsx
// aria-invalid + aria-describedby — works with any form approach
<Input
  id="email"
  name="email"
  aria-invalid={!!errors.email}
  aria-describedby={errors.email ? 'email-error' : undefined}
/>
{errors.email && (
  <p id="email-error" className="text-sm text-destructive mt-1" role="alert">
    {errors.email}
  </p>
)}
```

## Submit Button States

```
Default          →  Submitting (disabled + "Saving...")  →  Error (re-enable)
                                                          →  Success (close/reset)
```

```tsx
// With useActionState (React 19)
const [state, formAction, isPending] = useActionState(serverAction, initialState)

<Button type="submit" disabled={isPending}>
  {isPending ? 'Saving...' : 'Save'}
</Button>

// With useMutation (React Query)
<Button type="submit" disabled={mutation.isPending}>
  {mutation.isPending ? 'Saving...' : 'Save'}
</Button>
```

## Server Error Display via Mutation

```tsx
const mutation = useMutation({
  mutationFn: submitForm,
  onError: (error: Error) => {
    // Field-specific error from server
    if ('field' in error && typeof error.field === 'string') {
      setFieldError(error.field, error.message)
    } else {
      // General error — toast only
      toast.error(error.message || 'Something went wrong. Please try again.')
    }
  },
  onSuccess: () => {
    queryClient.invalidateQueries({ queryKey: ['relevant-key'] })
    toast.success('Saved successfully')
    onClose?.()
  },
})
```

## Multi-Step Forms

Validate current step fields before advancing. Never let the user skip to step 3 with invalid step 1.

```tsx
const [step, setStep] = useState(1)

// Step field mapping
const stepFields: Record<number, string[]> = {
  1: ['name', 'email'],
  2: ['address', 'city'],
  3: ['cardNumber'],
}

async function handleNext() {
  // Validate only current step fields (approach varies by form library)
  const currentFields = stepFields[step]
  const isValid = await validateFields(currentFields)
  if (isValid) setStep(step + 1)
}
```

## Async Field Validation

For checks that require a server round-trip (e.g., "is this email taken?"):

```tsx
const emailValue = watch('email') // or from state

const { data: emailExists } = useQuery({
  queryKey: ['email-check', emailValue],
  queryFn: () => checkEmailExists(emailValue),
  enabled: !!emailValue && emailValue.includes('@'),
  staleTime: 30_000, // don't re-check for 30s
})

// Show inline warning
{emailExists && (
  <p className="text-sm text-warning mt-1">This email is already registered</p>
)}
```

## Rules

- **Schema in `schemas/`** — shared between client form and server action/RPC
- **Never duplicate validation** — one Zod schema, two consumers (client + server)
- **`aria-invalid` + `aria-describedby`** on every field with potential errors
- **Disable submit while pending** — prevent double submissions
- **Trim strings** — `z.string().trim()` to prevent whitespace-only inputs
- **Toast for server errors** — never show raw SDK errors to users
- **Close/reset on success** — invalidate queries + close sheet/modal/navigate
- **Validate step before advancing** in multi-step forms
- **Async validation with staleTime** — avoid re-checking on every keystroke
- See also: `form-patterns` for react-hook-form + Zod integration
- See also: `react-19-forms` for useActionState, useFormStatus, useOptimistic
- See also: `mutation-validation` for the 80/20 validation principle
- See also: `accessibility-baseline` for general form a11y
