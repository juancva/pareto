# useEffect Discipline

useEffect is for side effects. Not for state sync, not for derived values, not for event handling.

> **Analogía:** useEffect es como una alarma de casa — solo se activa cuando algo EXTERNO pasa (alguien abre la puerta). No la usas para encender las luces de la cocina (eso se hace directo). AI genera código que pone alarmas en cada cuarto para encender luces — funciona pero es absurdo.

## What IS a Side Effect

```tsx
// ✅ These are side effects — useEffect is correct:
useEffect(() => {
  // Subscriptions (Supabase Realtime, WebSocket)
  const channel = supabase.channel("updates").subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}, []);

// DOM manipulation outside React
useEffect(() => {
  document.title = `${count} items`;
}, [count]);

// Timers
useEffect(() => {
  const id = setInterval(tick, 1000);
  return () => clearInterval(id);
}, []);

// External library init (chart.js, map, etc.)
useEffect(() => {
  const map = new MapboxGL({ container: ref.current });
  return () => map.remove();
}, []);
```

## What is NOT a Side Effect

```tsx
// ❌ State synchronization — compute during render
useEffect(() => {
  setFullName(`${first} ${last}`);
}, [first, last]);
// ✅ Fix: const fullName = `${first} ${last}`;

// ❌ Transforming data for display
useEffect(() => {
  setFilteredList(items.filter((i) => i.active));
}, [items]);
// ✅ Fix: const filteredList = items.filter(i => i.active);

// ❌ Responding to events (use event handler instead)
useEffect(() => {
  if (submitted) {
    sendForm(data);
  }
}, [submitted]);
// ✅ Fix: const handleSubmit = () => { sendForm(data); };

// ❌ Resetting state on prop change
useEffect(() => {
  setSelected(null);
}, [category]);
// ✅ Fix: use key prop — <Selector key={category} />
```

## The Decision Flowchart

```
Need to run code when something changes?
│
├─ Is it computing a value from state/props?
│  └─ YES → Compute during render (const x = ...) or useMemo
│
├─ Is it responding to a user action?
│  └─ YES → Event handler (onClick, onSubmit, onChange)
│
├─ Is it interacting with something OUTSIDE React?
│  (API subscription, DOM, timer, browser API, analytics)
│  └─ YES → useEffect ✅
│
└─ Is it syncing two pieces of state?
   └─ YES → You have too much state. Remove the derived one.
```

## Cleanup: Always Return a Cleanup Function

```tsx
// ❌ BAD — resource leak
useEffect(() => {
  const channel = supabase.channel("room").subscribe();
}, []);

// ✅ GOOD — cleanup on unmount
useEffect(() => {
  const channel = supabase.channel("room").subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}, []);

// ❌ BAD — Radix portal leak (causes removeChild errors)
// See MEMORY.md for full pattern
useEffect(() => {
  setSheetOpen(true);
}, []);

// ✅ GOOD — close portal on unmount
useEffect(() => {
  return () => {
    setSheetOpen(false);
  };
}, []);
```

## Dependency Array Rules

```tsx
// ❌ BAD — empty deps but uses external value (stale closure)
useEffect(() => {
  const interval = setInterval(() => {
    console.log(count); // Always logs initial count!
  }, 1000);
  return () => clearInterval(interval);
}, []);

// ✅ GOOD — include what you read
useEffect(() => {
  const interval = setInterval(() => {
    console.log(count); // Always current
  }, 1000);
  return () => clearInterval(interval);
}, [count]);

// ✅ ALSO GOOD — use functional updater to avoid dep
useEffect(() => {
  const interval = setInterval(() => {
    setCount((prev) => prev + 1); // No count dependency needed
  }, 1000);
  return () => clearInterval(interval);
}, []);
```

**Avoid:**

- `// eslint-disable-next-line react-hooks/exhaustive-deps` — fix the dependency first. If suppression is necessary, document WHY (e.g., intentional stale closure for performance)
- Empty `[]` when you use variables from outside — stale closure bug

## Syncing external state into a controlled input

When a controlled input needs to sync its value from an external source (URL state, parent prop), the `useEffect([externalValue])` that calls `setValue(externalValue)` MUST be guarded by a focus check. Without the guard, external state changes (e.g., URL cleared by a debounce effect) overwrite the user's in-progress text:

```tsx
const inputRef = useRef<HTMLInputElement>(null);

// BAD: clears active input when URL changes
useEffect(() => {
  setValue(externalValue);
}, [externalValue]);

// GOOD: only syncs when the user is NOT actively typing
useEffect(() => {
  if (document.activeElement !== inputRef.current) {
    setValue(externalValue);
  }
}, [externalValue]);
```

This is a valid use of useEffect (syncing from an external system) but requires the DOM check to avoid fighting the user's own input.

## Rules

- **Side effects only** — subscriptions, DOM, timers, analytics, external libs
- **Not for derived state** — compute during render or useMemo
- **Not for event responses** — use event handlers
- **Always cleanup** — return a function that cancels/unsubscribes
- **Prefer fixing dependencies over suppressing ESLint** — document trade-off if suppression is necessary
- **Prefer `key` prop for state reset** — useEffect + setState is acceptable when partial state preservation is needed
- See also: `react-anti-patterns` for the full anti-pattern catalog
- See also: `realtime-cleanup` for Supabase channel cleanup
