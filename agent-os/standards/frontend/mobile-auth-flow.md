# Mobile Auth Flow

Always implement all three parts together: `getSession`, `onAuthStateChange`, and `AppState` listener. Omitting any one causes session flicker, stale tokens, or missed sign-out events.

## The Three Parts

### Part 1: Initial session load

On mount, call `getSession()` to hydrate from SecureStore. Set `isLoading = true` until this resolves.

```ts
// GOOD: hydrate from SecureStore, handle errors, always clear loading
supabase.auth
  .getSession()
  .then(({ data: { session: s } }) => setSession(s))
  .catch(() => setSession(null)) // SecureStore corrupted, network unreachable
  .finally(() => setIsLoading(false));
```

```ts
// BAD: no error handling, loading state never clears on failure
const { data } = await supabase.auth.getSession();
setSession(data.session);
setIsLoading(false);
```

### Part 2: Live auth listener

Subscribe to `onAuthStateChange` for all subsequent events (sign in, sign out, token refresh). This is sync-only: never use async/await inside the callback.

```ts
// GOOD: sync-only callback, cleanup on unmount
const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, s) => {
  setSession(s); // sync state update only
});
return () => subscription.unsubscribe();
```

```ts
// BAD: async callback causes race conditions
supabase.auth.onAuthStateChange(async (_event, s) => {
  const profile = await fetchProfile(s?.user.id); // race condition
  setSession(s);
});
```

### Part 3: AppState token refresh

When the app returns to the foreground, resume auto-refresh. When backgrounded, stop unnecessary network calls.

```ts
// GOOD: resume/pause auto-refresh on AppState change
AppState.addEventListener("change", (state) => {
  if (!session) return; // skip if signed out
  if (state === "active") {
    supabase.auth.startAutoRefresh();
  } else {
    supabase.auth.stopAutoRefresh();
  }
});
```

## AuthGate pattern in root layout

`AuthGate` is a component inside the providers that handles navigation decisions and splash screen control:

```tsx
// apps/mobile/src/app/_layout.tsx
function AuthGate() {
  const { session, isLoading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;

    const inAuthGroup = segments[0] === "(auth)";
    if (!session && !inAuthGroup) {
      router.replace("/(auth)/login");
    } else if (session && inAuthGroup) {
      router.replace("/(app)");
    }

    // Hide AFTER navigation decision, not before
    SplashScreen.hideAsync();
  }, [session, isLoading, segments, router]);

  if (isLoading) return null; // keep splash visible, prevent flash

  return <Slot />;
}
```

Key rules:
- `SplashScreen.hideAsync()` fires AFTER the navigation decision, not before
- Return `null` (not a spinner) while loading: the native splash screen provides the UX
- Navigation logic lives in `AuthGate`, NOT in individual screens or route group layouts

## AuthProvider shape

```ts
type AuthContextValue = {
  session: Session | null;
  isLoading: boolean;
  signOut: () => Promise<void>;
};
```

The `useAuth()` hook throws if used outside `<AuthProvider>`. Wrap the entire app.

## Provider order

```tsx
<QueryClientProvider client={queryClient}>
  <AuthProvider>
    <AuthGate />
  </AuthProvider>
</QueryClientProvider>
```

`QueryClientProvider` must wrap `AuthProvider` so auth hooks can trigger React Query invalidations.

## When NOT to apply

- OAuth flows via `expo-web-browser` follow PKCE, not this pattern; see `frontend/expo-router-patterns` for the OAuth callback shape.
- Server-rendered pages (Next.js web) use cookie-based session via `lib/supabase/server.ts`, not this pattern.

## What the existing expo-router-patterns standard shows

`frontend/expo-router-patterns` shows the `<Redirect>` pattern for per-layout auth guards. This standard describes the centralized `AuthGate` approach used in Blueprint's root layout: use `AuthGate` for the root, `<Redirect>` only for nested group-level additional guards.

## Rules

- `getSession()` + `onAuthStateChange()` + `AppState` listener are all three required: none optional
- Never `async/await` inside `onAuthStateChange` callback
- `SplashScreen.hideAsync()` only after navigation decision is made
- Return `null` while `isLoading`, never a spinner or blank screen
- `useAuth()` must throw if called outside `AuthProvider`
- `signOut` catches errors: never let sign-out throw to the UI

## See also

- `frontend/expo-router-patterns` (Redirect guards, OAuth callback, deep linking)
- `frontend/mobile-observability` (PostHog wrapper used in auth events)
- `frontend/react-native-review-checklist` (auth section of mobile review gate)
- `.claude/rules/mobile-auth-pattern.md` (rule that enforces this standard at edit time)
