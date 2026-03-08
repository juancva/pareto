# Client-Side Rate Limiting: Debounce & Throttle

Prevent spam clicks, excessive API calls, and wasted bandwidth from the client.

> **Analogía:** Como el botón de un ascensor — no importa cuántas veces lo presiones, solo registra UN llamado. El debounce es "esperar a que dejes de presionar", el throttle es "solo registrar cada N segundos".

## Debounce vs Throttle

| Pattern | When to use | Example |
|---------|-------------|---------|
| **Debounce** | Wait until user STOPS doing something | Search input, auto-save, resize handler |
| **Throttle** | Execute at most once per N ms | Scroll handler, real-time position tracking |

## Debounce (Search / Auto-save)

```ts
// Custom hook — reusable across the app
function useDebouncedValue<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}

// Usage: search input
function SearchBar() {
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebouncedValue(query, 300);

  const { data } = useQuery({
    queryKey: ['search', debouncedQuery],
    queryFn: () => searchProducts(debouncedQuery),
    enabled: debouncedQuery.length > 2,
  });

  return <input value={query} onChange={e => setQuery(e.target.value)} />;
}
```

## Button Lock (Prevent Double Submit)

```tsx
function SubmitButton({ isPending, onClick, children }) {
  return (
    <Button
      onClick={onClick}
      disabled={isPending}
      aria-busy={isPending}
    >
      {isPending ? <Spinner /> : children}
    </Button>
  );
}
```

## Recommended Delays

| Action | Delay | Reason |
|--------|-------|--------|
| Search input | 300ms | Feels responsive but avoids spam |
| Auto-save | 1000ms | Reduce writes, user is still typing |
| Window resize | 150ms | Layout recalculation is expensive |
| Scroll tracking | 100ms | Smooth but not excessive |
| Form submit | Lock until complete | Prevent double submit |

## Rules

- **Search:** always debounce 300ms minimum — never fire on every keystroke
- **Submit buttons:** disable + show spinner while `isPending` (see `request-deduplication`)
- **Auto-save:** debounce 1s, show "Saving..." indicator
- **Never throttle/debounce** critical user actions (logout, cancel, emergency stop)
- Prefer `useDebouncedValue` hook over `lodash/debounce` — easier to test, no stale closures
- Server-side rate limiting is the real defense — client-side is UX, not security
