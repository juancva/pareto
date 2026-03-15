# Memory Leak Prevention

Every subscription without cleanup is a memory leak. React unmounts components — your side effects must clean up.

## The 4 Leak Sources

| Source | Cleanup Method |
|--------|---------------|
| Event listeners | `removeEventListener()` |
| Subscriptions (Realtime, WebSocket) | `removeChannel()` / `unsubscribe()` |
| Timers | `clearTimeout()` / `clearInterval()` |
| Fetch requests | `AbortController.abort()` |

## 1. Event Listeners

```tsx
// BAD: listener never removed
useEffect(() => {
  window.addEventListener('resize', handleResize);
}, []);

// GOOD: cleanup removes listener
useEffect(() => {
  window.addEventListener('resize', handleResize);
  return () => window.removeEventListener('resize', handleResize);
}, []);
```

## 2. Supabase Realtime

```tsx
// BAD: channel stays open after unmount
useEffect(() => {
  const channel = supabase
    .channel('orders')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, handleChange)
    .subscribe();
}, []);

// GOOD: remove channel on cleanup
useEffect(() => {
  const channel = supabase
    .channel('orders')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, handleChange)
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}, []);
```

## 3. Timers

```tsx
// BAD: interval fires after unmount
useEffect(() => {
  setInterval(() => setCount((c) => c + 1), 1000);
}, []);

// GOOD: clear on unmount
useEffect(() => {
  const id = setInterval(() => setCount((c) => c + 1), 1000);
  return () => clearInterval(id);
}, []);
```

## 4. Fetch with AbortController

```tsx
// BAD: response arrives after unmount
useEffect(() => {
  fetch('/api/data').then((res) => res.json()).then(setData);
}, []);

// GOOD: abort fetch on unmount
useEffect(() => {
  const controller = new AbortController();
  fetch('/api/data', { signal: controller.signal })
    .then((res) => res.json())
    .then(setData)
    .catch((err) => {
      if (err.name !== 'AbortError') throw err;
    });
  return () => controller.abort();
}, []);
```

## React Query Handles This

React Query cancels requests automatically on unmount — no manual AbortController needed for data fetching. Focus on cleaning up Realtime subscriptions, event listeners, and timers.

## Rules

- **Every useEffect with a side effect MUST return a cleanup function**
- **Supabase Realtime: always `removeChannel()`** — open channels hit connection limits
- **Use AbortController for raw fetch** — or use React Query which handles it
- **Timers: always `clearTimeout`/`clearInterval` on unmount**
- **Debounced functions: call `.cancel()` on unmount**
- See also: `useEffect-discipline` for when and how to use useEffect
- See also: `realtime-cleanup` for Supabase channel patterns
