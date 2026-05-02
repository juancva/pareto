# SDK Type Guards

Use Supabase SDK's exported type guards — never manual property checks or unsafe casts.

```ts
// BAD — matches any Error with a status property (fetch, Axios, etc.)
if (err instanceof Error && "status" in err) {
  return toAuthError(err as AuthError).message;
}

// BAD — correct discriminant but requires unsafe double cast
if (err instanceof Error && "__isAuthError" in err) {
  return toAuthError(err as unknown as AuthError).message;
}

// GOOD — SDK type guard, proper narrowing, no cast needed
import { isAuthError } from "@supabase/supabase-js";

if (isAuthError(err)) {
  return toAuthError(err).message;
}
```

## Available Guards

| Guard | Import | Checks |
|-------|--------|--------|
| `isAuthError(err)` | `@supabase/supabase-js` | `err.__isAuthError === true` |

## Why

- Manual `"status" in err` false-positives on fetch errors, Axios errors, and any Error subclass with a status property
- `as unknown as AuthError` double cast bypasses TypeScript — if `AuthError` shape changes, no compiler warning
- SDK guards are maintained by the Supabase team and evolve with the SDK

## RPC Timeout: No AbortController

`supabase.rpc()` does NOT accept an `AbortSignal`. The third parameter only takes `{ head?, get?, count? }`. Passing `{ signal: controller.signal }` compiles but is silently ignored (TypeScript 2353 with strict config).

```ts
// BAD: TS2353 — "signal" is not in the options type
const controller = new AbortController();
const { data } = await supabase.rpc("get_my_profile", undefined, {
  signal: controller.signal, // ← TS error: Object literal may only specify known properties
});

// GOOD: use Promise.race for client-side timeouts
const rpcPromise = supabase.rpc("get_my_profile");
const timeoutPromise = new Promise<null>((resolve) =>
  setTimeout(() => resolve(null), 10_000),
);
const result = await Promise.race([rpcPromise, timeoutPromise]);
const data = result && "data" in result ? result.data : null;
```

This pattern is safe: if the RPC wins, the timeout timer is still running but its `resolve(null)` is a no-op. If the timeout wins, the RPC result is discarded when it eventually resolves.

## Rules

- Always use SDK-exported type guards when available
- If no SDK guard exists, create a local type guard function (`function isFoo(err: unknown): err is Foo`) — never inline `as` casts in catch blocks
- Centralize error handling in a single utility (e.g., `handleAuthError` in `lib/supabase/errors.ts`) — don't repeat type checks in every form
- For RPC calls that need a timeout, use `Promise.race` — never pass `signal` to `supabase.rpc()`

## Cross-references

- `supabase/auth-flow` — auth route structure and form patterns
- `global/error-taxonomy` — consistent error codes across API boundaries
