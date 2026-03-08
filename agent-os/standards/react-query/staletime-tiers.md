# StaleTime Tiers

Define cache freshness per data type. Use constants, never inline numbers.

## Tiers

```ts
// src/lib/query-config.ts
export const CACHE_TIERS = {
  /** Realtime-backed or polling data */
  REALTIME: 0,
  /** Fast-changing: admin lists, seller dashboards, active sessions */
  FRESH: 30 * 1000,       // 30 seconds
  /** Moderate: search results, user data, product detail */
  STANDARD: 60 * 1000,    // 1 minute
  /** Slow-changing: lookups, settings, feature flags */
  STABLE: 5 * 60 * 1000,  // 5 minutes
} as const;
```

## Assignment Guide

| Data type | Tier | Why |
|-----------|------|-----|
| Realtime-subscribed data | `REALTIME` (0) | Channel handles updates |
| Admin user list, seller sales | `FRESH` (30s) | Changes frequently |
| Search results, product detail | `STANDARD` (1min) | Moderate change rate |
| Resource types, practice areas | `STABLE` (5min) | Rarely changes |
| Feature flags, platform settings | `STABLE` (5min) | Admin-controlled |

## Server-Side Caching (Next.js) — Separate from React Query

> **Importante:** `revalidate` aplica SOLO a Server Components y Route Handlers. React Query maneja cache del lado del cliente con `staleTime` / `gcTime`. Son sistemas separados.

```ts
// SOLO en Server Components: app/products/page.tsx
export const revalidate = 60; // ISR: regenerate every 60s

// SOLO en Server Components: per-fetch revalidation
const products = await fetch('/api/products', {
  next: { revalidate: 300 }, // Cache 5 min on server
});

// On-demand revalidation (after mutation)
import { revalidatePath } from 'next/cache';
revalidatePath('/products'); // Purge specific page cache
```

| Strategy | When | Example |
|----------|------|---------|
| `revalidate: 0` | Always fresh (SSR) | User dashboard, cart |
| `revalidate: 60` | ISR (regenerate periodically) | Product listings, blog posts |
| `revalidate: 3600` | Long cache | Static pages, documentation |
| `revalidatePath()` | On-demand after mutations | After product create/update |

## Rules

- Import `CACHE_TIERS` in every hook — never use raw numbers
- Match `gcTime` to `staleTime` only when needed (default is fine)
- `refetchOnWindowFocus: true` only for critical data (cart, purchases)
- Conditional polling (`refetchInterval`) only for status checks
- **Next.js SSR:** use `revalidate` for server-side caching — separate from React Query client cache
- **Invalidation chain:** mutation → `invalidateQueries` (client) + `revalidatePath` (server) if using ISR
