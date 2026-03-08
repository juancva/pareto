# React Anti-Patterns (AI-Generated Code)

AI tools generate these patterns constantly. Learn to spot and reject them.

> **Analogía:** Como un chef que pone sal en TODO — técnicamente la sal no está mal, pero ponerla donde no se necesita arruina el plato. Estas son las "sales innecesarias" que AI pone en tu código React.

## 1. Derived State in useState (Most Common)

```tsx
// ❌ BAD — storing what can be computed
const [fullName, setFullName] = useState('');
useEffect(() => { setFullName(`${firstName} ${lastName}`); }, [firstName, lastName]);

// ✅ GOOD — compute during render (useMemo only if expensive)
const fullName = `${firstName} ${lastName}`;
const filteredItems = items.filter(i => i.active); // inline for small lists
```

**Rule:** If a value can be calculated from existing state/props, it's NOT state.

## 2. Over-Memoization

```tsx
// ❌ BAD — useMemo for cheap operations
const label = useMemo(() => `Hello ${name}`, [name]);

// ✅ GOOD — just compute it
const label = `Hello ${name}`;

// ❌ BAD — useCallback on every handler
const handleClick = useCallback(() => {
  setOpen(true);
}, []);

// ✅ GOOD — useCallback only when passed to memoized children
const handleClick = () => setOpen(true);
```

**When to memoize:**
- `useMemo`: expensive calculations (>1ms), large array operations
- `useCallback`: function passed as prop to `React.memo()` child
- **Never:** string concatenation, simple conditionals, object access

## 3. useEffect for Non-Side-Effects

See `useEffect-discipline.md` for the full guide. Quick test:

```tsx
// ❌ NOT a side effect — don't use useEffect
useEffect(() => { setTotal(price * quantity); }, [price, quantity]);

// ✅ Side effects: API calls, subscriptions, DOM manipulation, timers
useEffect(() => {
  const channel = supabase.channel('updates').subscribe();
  return () => { supabase.removeChannel(channel); };
}, []);
```

## 4. Props Spreading Without Control

```tsx
// ❌ BAD — passes everything, including invalid HTML attributes
function Button({ ...props }) {
  return <button {...props} />;
}

// ✅ GOOD — destructure what you need, spread the rest explicitly
function Button({ variant, size, children, ...htmlProps }: ButtonProps) {
  return <button className={cn(variants[variant])} {...htmlProps}>{children}</button>;
}
```

## 5. Conditional Rendering Pitfalls

```tsx
// ❌ BAD — 0 renders as "0" in JSX
{items.length && <List items={items} />}

// ✅ GOOD — explicit boolean
{items.length > 0 && <List items={items} />}

// ❌ BAD — adjacent conditionals cause removeChild errors with portals
{isLoading && <Spinner />}
{!isLoading && data && <Results />}
{!isLoading && !data && <Empty />}

// ✅ GOOD — ternary with key props (see Radix portal note in MEMORY.md)
{isLoading ? (
  <Spinner key="loading" />
) : data ? (
  <Results key="results" data={data} />
) : (
  <Empty key="empty" />
)}
```

## 6. Fetching in useEffect (When React Query Exists)

```tsx
// ❌ BAD — manual fetch + manual loading/error state
const [data, setData] = useState(null);
const [loading, setLoading] = useState(true);
useEffect(() => { fetch('/api/items').then(r => r.json()).then(setData); }, []);

// ✅ GOOD — React Query handles caching, dedup, retries, loading states
const { data, isLoading } = useQuery({ queryKey: ['items'], queryFn: fetchItems });
```

**Rule:** Prefer React Query when it's in your stack. Without React Query, useEffect+fetch is acceptable with proper cleanup.

## 7. Giant Components

```tsx
// ❌ BAD — 300+ line component with mixed concerns
function DashboardPage() {
  // 20 useState hooks
  // 5 useEffect hooks
  // 3 form handlers
  // inline JSX for modals, tables, filters, charts
}

// ✅ GOOD — split by responsibility (see component-patterns.md)
function DashboardPage() {
  return (
    <DashboardFilters />
    <DashboardTable />
    <DashboardChart />
  );
}
```

## Quick Rejection Checklist

| Pattern | Reject? | Why |
|---------|---------|-----|
| `useState` + `useEffect` to sync derived data | Yes | Compute during render |
| `useMemo` for string/number operations | Yes | Unnecessary overhead |
| `useCallback` on every function | Yes | Only when needed for memoized children or ref stability |
| `useEffect` with `fetch()` | Yes (if React Query available) | Prefer React Query for ongoing data needs |
| `{count && <Component />}` | Yes | Renders "0" |
| Component > 150 lines | Review | Likely needs splitting |
| > 5 useState in one component | Review | Extract to custom hook |

## Rules

- **If it can be computed, don't store it** — derived state is NOT state
- **Memoize with a reason** — "because AI generated it" is not a reason
- **useEffect is for side effects ONLY** — see `useEffect-discipline`
- **React Query replaces useEffect+fetch** — always, no exceptions
- **Split at 150 lines or 3 responsibilities** — see `component-patterns`
- See also: `useEffect-discipline` for deep useEffect patterns
- See also: `component-patterns` for splitting guidelines
- See also: `state-management` for choosing the right state tool
