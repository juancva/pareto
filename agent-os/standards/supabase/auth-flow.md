# Authentication Flow

## Route structure

| Route | Purpose |
|---|---|
| `/auth/login` | Login |
| `/auth/sign-up` | Registration |
| `/auth/forgot-password` | Request password reset |
| `/auth/update-password` | Set new password after reset |
| `/auth/sign-up-success` | Post-registration confirmation |
| `/logout` | Signs out and redirects to `/login` |
| `/protected/*` | All authenticated pages go here |

## How auth forms work

Auth forms are client components — they call Supabase directly. No Server Actions needed for auth.

Pattern for every auth form:
1. `"use client"` at top of file
2. Import `createClient` from `@/lib/supabase/client`
3. Call Supabase auth method inside the submit handler
4. Show error with `useState<string | null>(null)`
5. Redirect on success with `useRouter().push("/protected")`

## emailRedirectTo — always use window.location.origin

```ts
// ✅ Works in local dev AND production
await supabase.auth.signUp({
  email,
  password,
  options: {
    emailRedirectTo: `${window.location.origin}/protected`,
  },
});

// ❌ Never hardcode
emailRedirectTo: "https://myapp.com/protected"
```

## Protecting new pages

Just create the page inside `/protected/`. The proxy automatically enforces auth for all routes not on the allow-list. No extra code needed.

## Error handling in auth forms

```tsx
// Standard pattern — show errors inline, never use alert()
const [error, setError] = useState<string | null>(null);

try {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  router.push("/protected");
} catch (error: unknown) {
  setError(error instanceof Error ? error.message : "An error occurred");
} finally {
  setIsLoading(false);
}

// In JSX:
{error && <p className="text-sm text-red-500">{error}</p>}
```
