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

## Blueprint Pattern

In Next.js App Router, route-level boundaries use `error.tsx` files (default export, `"use client"`). Blueprint provides:

- **`ErrorState`** (`components/error-state.tsx`): reusable Alert-based error display with title, description, and optional retry button. Pure presentational.
- **`useReportBoundaryError(error)`** (`lib/hooks/use-report-boundary-error.ts`): reports errors to observability. Use in every `error.tsx` file to avoid duplicating the `useEffect` + `reportError` pattern.
- **`PASSWORD_RULES`** pattern: shared validation rules consumed by both validator and UI (SSoT for error-related logic).

```tsx
// Every error.tsx follows this pattern:
"use client";
import { useReportBoundaryError } from "@/lib/hooks/use-report-boundary-error";
import { ErrorState } from "@/components/error-state";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useReportBoundaryError(error);
  return <ErrorState onRetry={reset} />;
}
```

## Rules

- Every app needs at least a route-level boundary (Level 1)
- Sections that fetch their own data independently → wrap in Level 2
- `React.lazy()` imports should always be wrapped in both `Suspense` + `ErrorBoundary`
- Always log errors via `useReportBoundaryError` hook (never `console.error` directly)
- Never show raw error messages to users — show friendly fallback UI via `ErrorState`
- Pair with `react-error-boundary` library (provides `useErrorBoundary` hook for imperative reset)
