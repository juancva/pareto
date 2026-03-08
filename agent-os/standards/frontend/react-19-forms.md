# React 19 Form Hooks

New hooks for handling forms with Server Actions. These replace manual `useState` loading patterns.

## useActionState — form + server action lifecycle

Manages the full lifecycle of a Server Action call: pending, result, error. Replaces manual `isLoading` + `error` state.

```tsx
'use client'
import { useActionState } from 'react'
import { updateProfileAction } from '@/actions/profile'

export function ProfileForm() {
  const [state, formAction, isPending] = useActionState(
    updateProfileAction,
    { error: null, success: false } // initial state
  )

  return (
    <form action={formAction}>
      <input name="displayName" required />
      {state.error && <p className="text-sm text-destructive">{state.error}</p>}
      <button type="submit" disabled={isPending}>
        {isPending ? 'Saving...' : 'Save'}
      </button>
    </form>
  )
}
```

The Server Action receives `(prevState, formData)` as arguments:

```ts
'use server'
export async function updateProfileAction(prevState: unknown, formData: FormData) {
  // ... validation, auth, mutation
  return { error: null, success: true }
}
```

## useFormStatus — pending state in submit button

Reads the pending state of the nearest parent `<form>`. Must be in a **child** component, not the form component itself.

```tsx
'use client'
import { useFormStatus } from 'react-dom'

// ✅ Separate component — child of the form
function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus()
  return (
    <button type="submit" disabled={pending}>
      {pending ? 'Saving...' : label}
    </button>
  )
}

// Parent form uses SubmitButton as a child
function MyForm() {
  return (
    <form action={myServerAction}>
      <input name="email" />
      <SubmitButton label="Subscribe" /> {/* works here */}
    </form>
  )
}
```

## useOptimistic — instant UI before server confirms

Show the result immediately while the server processes. React automatically rolls back if the action fails.

**Only use when:**
- The operation is reversible
- Rollback is guaranteed on failure
- The optimistic update is simple (adding/removing an item)

```tsx
'use client'
import { useOptimistic, useTransition } from 'react'
import { toggleLikeAction } from '@/actions/posts'

export function LikeButton({ postId, initialLiked }: { postId: string; initialLiked: boolean }) {
  const [optimisticLiked, setOptimisticLiked] = useOptimistic(initialLiked)
  const [, startTransition] = useTransition()

  return (
    <button
      onClick={() => {
        startTransition(async () => {
          setOptimisticLiked(!optimisticLiked) // instant feedback
          await toggleLikeAction(postId)       // server call
        })
      }}
    >
      {optimisticLiked ? '❤️ Liked' : '🤍 Like'}
    </button>
  )
}
```

## When to use which pattern

| Scenario | Use |
|---|---|
| Form with `<form action={...}>` | `useActionState` |
| Submit button that needs pending state | `useFormStatus` |
| Toggle/like/delete with instant feedback | `useOptimistic` |
| Complex form with many fields, validation | `react-hook-form` + `zodResolver` (see `form-patterns`) |

## useFormState is gone — do not use

`useFormState` from `react-dom` is deprecated in React 19. Replace all instances with `useActionState` from `react`.

```tsx
// ❌ Deprecated
import { useFormState } from 'react-dom'

// ✅ React 19
import { useActionState } from 'react'
```
