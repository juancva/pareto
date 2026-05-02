# Server Actions Security

Server Actions are public HTTP POST endpoints. Anyone can call them. Treat them like an API route, not internal code.

## The 3 mandatory checks

Every Server Action that touches user data must have all three, in this order:

```ts
'use server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'

const updateProfileSchema = z.object({
  displayName: z.string().min(2).max(50).trim(),
  bio: z.string().max(500).trim().optional(),
})

export async function updateProfile(formData: FormData) {
  // 1. AUTHENTICATION — who is calling this?
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser() // getUser(), not getClaims()
  if (!user) return { error: 'Unauthorized' }

  // 2. INPUT VALIDATION — what did they send?
  const parsed = updateProfileSchema.safeParse({
    displayName: formData.get('displayName'),
    bio: formData.get('bio'),
  })
  if (!parsed.success) return { error: parsed.error.flatten().fieldErrors }

  // 3. AUTHORIZATION — are they allowed to do this specific thing?
  const { error } = await supabase
    .from('profiles')
    .update(parsed.data)
    .eq('user_id', user.id) // explicit ownership check, in addition to RLS

  if (error) return { error: 'Failed to update' }

  revalidatePath('/profile')
  return { success: true }
}
```

## getUser() in Server Actions — not getClaims()

| Method | Use in | Reason |
|---|---|---|
| `getClaims()` | `proxy.ts`, read-only pages | Fast, no network, good enough for gating |
| `getUser()` | **Server Actions, mutations** | Validates token with Supabase server — catches banned/deleted users |

```ts
// ❌ Wrong for mutations — doesn't detect revoked sessions
const { data } = await supabase.auth.getClaims()

// ✅ Correct for mutations
const { data: { user } } = await supabase.auth.getUser()
if (!user) return { error: 'Unauthorized' }
```

## Edge Function proxy Server Actions need getUser() too

Server Actions that invoke Edge Functions via `supabase.functions.invoke()` are still mutations. The Edge Function runs with the user's token, but the Server Action must verify the user is still active before forwarding the request:

```ts
// ❌ Wrong: skips user verification before proxying to Edge Function
export async function invokeEdgeFunction<T>(functionName: string, body?: Record<string, unknown>) {
  const supabase = await createClient();
  const { data, error } = await supabase.functions.invoke(functionName, { body });
  // ...
}

// ✅ Correct: verifies user is active before proxying
export async function invokeEdgeFunction<T>(functionName: string, body?: Record<string, unknown>) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { data: null, error: { code: "UNAUTHENTICATED", message: "Authentication required." } };
  const { data, error } = await supabase.functions.invoke(functionName, { body });
  // ...
}
```

## CSRF is built in — don't add a library

Next.js Server Actions automatically:
- Only accept `POST` requests
- Compare `Origin` vs `Host` headers (mismatch = aborted)
- Work with `SameSite=Lax` cookies (Supabase default)

You do NOT need a CSRF token library for Server Actions. You DO need CSRF protection on custom Route Handlers (`/app/api/**`) that accept form data.

## Return errors, don't throw

```ts
// ❌ Throws — crashes the component, hard to show to user
if (!user) throw new Error('Unauthorized')

// ✅ Returns — caller can display the error in the UI
if (!user) return { error: 'You must be logged in' }
```

## Naming convention

Name Server Actions with the `Action` suffix and keep them in `actions/` files:

```
app/
  actions/
    profile.ts     → updateProfileAction, deleteProfileAction
    posts.ts       → createPostAction, publishPostAction
```

## Revalidate after mutations

Always call `revalidatePath()` or `revalidateTag()` after a successful mutation, so the UI updates:

```ts
revalidatePath('/profile')        // revalidate a specific path
revalidatePath('/posts', 'page')  // revalidate all pages under /posts
revalidateTag('posts')            // revalidate by cache tag
```
