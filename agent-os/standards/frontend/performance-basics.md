# Performance Basics: Measure Before Optimizing

Don't optimize what you haven't measured. Most performance issues come from 3 things: too much JavaScript, too many re-renders, too large images.

**First split the symptom into two buckets, they have different fixes and different tools:** browser-render cost (DevTools Performance tab: JS, re-renders, layout) vs data-fetch cost (DevTools Network tab + DB query plan). "The page is slow" is not one problem. Name the bucket before proposing a fix. (Same layer-first discipline as the `/debug` skill.)

> **Analogía:** Como afinar un carro — no le pones turbo hasta confirmar que el problema no son llantas desinfladas. Primero diagnostica, después arregla.

## Code Splitting (rutas)

```tsx
// Split heavy pages into lazy-loaded chunks
const Dashboard = React.lazy(() => import('@/features/dashboard'));
const Settings = React.lazy(() => import('@/features/settings'));

// Always wrap in Suspense
<Suspense fallback={<PageSkeleton />}>
  <Dashboard />
</Suspense>
```

- Lazy-load routes in apps with many pages. For small apps (<5 routes), measure bundle size first
- Next.js does this automatically with `app/` directory

## Memoization Rules

```tsx
// DON'T: memoize by default (premature optimization)
const value = useMemo(() => items.length, [items]); // useless

// DO: memoize only expensive computations
const filtered = useMemo(
  () => items.filter(i => matchesComplexCriteria(i)),
  [items, criteria]
);

// DO: useCallback for functions passed to memoized children
const handleClick = useCallback(() => {
  doSomething(id);
}, [id]);
```

| Use memoization when | Skip when |
|---------------------|-----------|
| Computation > 1ms (filter/sort large arrays) | Simple property access or arithmetic |
| Function passed to `React.memo` child | Function used in same component only |
| Reference stability matters (dependency of other hooks) | No child components care about reference |

## Imports

```ts
// BAD: imports entire library
import _ from 'lodash';

// GOOD: imports only what you need
import debounce from 'lodash/debounce';
```

## Images

- Use `next/image` with explicit `width`/`height` to prevent layout shift
- Lazy load images below the fold (`loading="lazy"`)
- Use WebP/AVIF format when possible
- See `supabase/storage-and-images` standard for upload optimization

## Rules

- **Measure first:** React DevTools Profiler to identify slow components
- **Lazy-load routes:** every route except the main entry point
- **Import specific:** never import entire libraries
- **Memoize with reason:** only when you can name the specific re-render problem
- **No premature optimization:** 3 similar lines > clever abstraction that saves 0.1ms
