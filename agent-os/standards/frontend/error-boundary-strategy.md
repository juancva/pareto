# Error Boundary Strategy: 3 Levels

Error boundaries prevent one broken component from crashing the entire page.

> **Analogía:** Como fusibles en una casa eléctrica — uno por piso, uno por habitación. Si se funde uno, no se apaga toda la casa. Solo se cae la sección rota.

## The 3 Levels

| Level | Where | Fallback | When to use |
|-------|-------|----------|-------------|
| Route | Layout wrapper | Full error page + "Go Home" button | Catch any unhandled error in the page |
| Section | Around page sections | Inline error + "Retry" button | Isolate independent sections |
| Component | Around risky components | Skeleton or simplified version | Third-party widgets, dynamic imports |

## Implementation

```tsx
// Level 1: Route-level (in layout)
<ErrorBoundary fallback={<FullPageError />}>
  <Outlet />  {/* or {children} in Next.js */}
</ErrorBoundary>

// Level 2: Section-level
<ErrorBoundary fallback={<SectionError onRetry={refetch} />}>
  <ProductReviews productId={id} />
</ErrorBoundary>

// Level 3: Component-level (lazy loaded)
<ErrorBoundary fallback={<Skeleton className="h-40" />}>
  <Suspense fallback={<Skeleton className="h-40" />}>
    <LazyChart data={salesData} />
  </Suspense>
</ErrorBoundary>
```

## Rules

- Every app needs at least a route-level boundary (Level 1)
- Sections that fetch their own data independently → wrap in Level 2
- `React.lazy()` imports should always be wrapped in both `Suspense` + `ErrorBoundary`
- Always log errors: `componentDidCatch` or `onError` prop → console + error service
- Never show raw error messages to users — show friendly fallback UI
- Pair with `react-error-boundary` library (provides `useErrorBoundary` hook for imperative reset)
