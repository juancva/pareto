# Auth Listener: Sync Only

NEVER use async/await inside `onAuthStateChange`.
The listener is synchronous — async calls inside it deadlock session initialization.

## Why This Matters

Supabase holds a lock while the auth listener runs. If you `await` inside it,
the lock never releases, and the app hangs on "loading" forever.

## Pattern

```ts
// BAD: deadlocks the entire auth system
supabase.auth.onAuthStateChange(async (event, session) => {
  const profile = await fetchProfile(session.user.id); // DEADLOCK
  setProfile(profile);
});

// GOOD: sync handler, async work in separate effect
supabase.auth.onAuthStateChange((event, session) => {
  setSession(session);    // sync only
  setUser(session?.user); // sync only
});

// Async work triggered by state change
useEffect(() => {
  if (user?.id) {
    fetchProfile(user.id).then(setProfile);
  }
}, [user?.id]);
```

## Session Refresh & Expiry Handling

```ts
// Supabase auto-refreshes tokens before expiry (default: 1 hour)
// But handle edge cases:

// 1. Token expired while user was away (laptop closed for days)
supabase.auth.onAuthStateChange((event, session) => {
  if (event === 'TOKEN_REFRESHED') {
    // Token refreshed successfully — nothing to do
  }
  if (event === 'SIGNED_OUT') {
    // Token couldn't refresh — redirect to login
    router.push('/login');
  }
});

// 2. Detect expired session on API call failure
function handleAuthError(error: Error) {
  if (error.message.includes('JWT expired')) {
    // Force re-auth
    supabase.auth.signOut();
    router.push('/login?reason=session_expired');
  }
}
```

## Cross-Tab Session Sync

```ts
// When user logs out in Tab A, Tab B should know immediately
// Supabase handles this via storage events (localStorage)

// But if you use cookies (@supabase/ssr), add manual sync:
useEffect(() => {
  function handleStorageChange(e: StorageEvent) {
    if (e.key === 'supabase.auth.token' && !e.newValue) {
      // Another tab logged out — redirect this tab too
      setUser(null);
      router.push('/login');
    }
  }
  window.addEventListener('storage', handleStorageChange);
  return () => window.removeEventListener('storage', handleStorageChange);
}, []);
```

## Rules

- `onAuthStateChange` callback: set state ONLY, no await
- Trigger async work via `useEffect` reacting to state changes
- Post-login: get userId from `supabase.auth.getSession()` directly, not from React state
- **Handle TOKEN_REFRESHED and SIGNED_OUT events** — redirect on auth failure
- **Cross-tab sync** — detect logout in other tabs via storage events
- **Expired session** — show friendly message, not raw error
- See also: `cookie-security` for token storage best practices
