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

## React state batching gap (useRef mirror)

The `if (isLoading) return` state guard is NOT enough when the handler can be re-entered before React flushes the state update: rapid double-click, held Enter, or a synchronous re-fire all read the stale `isLoading` (still `false`) and slip through. The state guard only catches re-entries that happen after the next paint.

For any handler where a second invocation can fire before paint, pair a `useRef(false)` mirror that reads/writes synchronously. The ref is the correctness layer; the state is the UI-feedback layer. Both are required.

```tsx
// GOOD — ref guard (synchronous) + state (UI feedback)
const isSubmittingRef = useRef(false); // reads are synchronous, never stale
const [isSubmitting, setIsSubmitting] = useState(false);

const handleSubmit = async (e: React.FormEvent) => {
  e.preventDefault();
  if (isSubmittingRef.current) return; // correctness: blocks re-entry before paint
  isSubmittingRef.current = true;
  setIsSubmitting(true); // UI: disables button, shows spinner
  try {
    // ...
  } finally {
    isSubmittingRef.current = false;
    setIsSubmitting(false);
  }
};
```

Reference uses: `apps/web/lib/auth/use-auth-form.ts` (auth submit), `apps/web/components/admin/legal-page-editor.tsx` (save), `apps/web/components/ui/minimal-tiptap/.../image-view-block.tsx` (upload).

## Rules

- For re-entrant-capable handlers, the `useRef(false)` mirror is the real guard; the `isLoading` state check alone has a batching gap
- Reset the ref in `finally` so a failed attempt can be retried
- Guard goes BEFORE `setIsLoading(true)` — checking the current value before setting it
- Keep `disabled={isLoading}` on the button too — it's the UX layer (visual feedback)
- Never use `await new Promise(setTimeout)` in catch blocks as a "debounce" — it causes memory leaks on unmount and blocks retries while showing contradictory UI (error visible + loading spinner)
- If you need post-error throttling, use a separate `isThrottled` state with `useEffect` cleanup

## Cross-references

- `frontend/client-rate-limiting` — debounce/throttle for search, scroll, auto-save
- `frontend/async-ui-states` — loading, error, empty, success states
- `frontend/memory-leak-prevention` — cleanup patterns for timers
