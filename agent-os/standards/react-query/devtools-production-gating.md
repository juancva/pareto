# ReactQueryDevtools Production Gating

ReactQueryDevtools adds ~200KB to the production bundle if imported unconditionally.

## Pattern

```tsx
import dynamic from "next/dynamic";

const ReactQueryDevtools =
  process.env.NODE_ENV === "development"
    ? dynamic(() => import("@tanstack/react-query-devtools").then((mod) => mod.ReactQueryDevtools))
    : () => null;
```

## Why

- `process.env.NODE_ENV` check enables tree-shaking (dead code elimination at build time)
- `dynamic()` ensures the import only happens client-side in dev
- Without this, devtools bundle ships to production users (~200KB wasted)

## Applies to

All Next.js + React Query projects. Check in code-reviewer and frontend-reviewer.
