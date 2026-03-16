# Form Handler Guard

Every async form handler MUST have `if (isLoading) return` as first line after `e.preventDefault()`.

```tsx
// BAD — disabled button is UX only, Enter key bypasses it
const handleSubmit = async (e: React.FormEvent) => {
  e.preventDefault();
  setIsLoading(true);
  // ... rapid Enter presses fire multiple calls
};

// GOOD — handler-level guard is the real protection
const handleSubmit = async (e: React.FormEvent) => {
  e.preventDefault();
  if (isLoading) return;
  setIsLoading(true);
  // ...
};
```

## Why

- `disabled={isLoading}` on `<Button>` only prevents click-based submissions
- Holding Enter fires `onSubmit` directly on the `<form>`, bypassing the disabled button
- React state batching means `setIsLoading(true)` is async — a second invocation can fire before state updates
- Server-side rate limiting (Supabase `over_request_rate_limit`) is the security backstop, but the guard prevents unnecessary network calls

## Rules

- Guard goes BEFORE `setIsLoading(true)` — checking the current value before setting it
- Keep `disabled={isLoading}` on the button too — it's the UX layer (visual feedback)
- Never use `await new Promise(setTimeout)` in catch blocks as a "debounce" — it causes memory leaks on unmount and blocks retries while showing contradictory UI (error visible + loading spinner)
- If you need post-error throttling, use a separate `isThrottled` state with `useEffect` cleanup

## Cross-references

- `frontend/client-rate-limiting` — debounce/throttle for search, scroll, auto-save
- `frontend/async-ui-states` — loading, error, empty, success states
- `frontend/memory-leak-prevention` — cleanup patterns for timers
