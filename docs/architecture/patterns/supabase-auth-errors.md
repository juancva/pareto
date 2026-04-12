---
TITLE: Supabase Auth Error Handling
AI_CONTEXT: Load when handling errors from Supabase auth operations (login, signup, password reset, session refresh)
DEPENDENCIES:
  - ../technical-inventory/functions.md
TECH: [supabase, nextjs]
STATUS: active
---

# Supabase auth error handling

## The correct pattern: `isAuthError()`

Use the `isAuthError()` type guard exported from `@supabase/supabase-js` (available since v2). It narrows the type to `AuthError` without unsafe casts.

```ts
import { isAuthError } from "@supabase/supabase-js";

if (isAuthError(err)) {
  return toAuthError(err).message; // properly narrowed, no cast needed
}
```

## Anti-patterns (never use)

### `"status" in err`

Matches any `Error` that happens to have a `status` property (fetch errors, Axios errors, etc.), causing false positives. Not specific to Supabase auth.

### `"__isAuthError" in err`

Checks the correct internal discriminant, but requires an unsafe double cast (`as unknown as AuthError`) to access the property. Fragile and unnecessarily complex when `isAuthError()` exists.

## Scope

Applies to all Supabase projects, not just Blueprint. Discovered during a review-loop session (2026-03-15).

*Last updated: 2026-03-24*
