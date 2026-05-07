# Next.js App Router Conventions

Server Components by default. Client Components only when you need interactivity.

## Server vs Client Decision

```
Does this component need useState, useEffect, useContext, onClick,
onChange, onSubmit, browser APIs, or React Query hooks?

YES → "use client"
NO  → Server Component (default, don't add anything)
```

### Push "use client" Down

```tsx
// ❌ BAD — entire page is client
"use client"
export default function ProductsPage() {
  const { data } = useQuery({ queryKey: ['products'], queryFn: fetchProducts });
  return (
    <div>
      <h1>Products</h1>           {/* This could be server-rendered */}
      <ProductFilters />
      <ProductList data={data} />
    </div>
  );
}

// ✅ GOOD — only interactive parts are client
// app/products/page.tsx (Server Component)
export default async function ProductsPage() {
  return (
    <div>
      <h1>Products</h1>
      <ProductsClientSection />   {/* Only this is "use client" */}
    </div>
  );
}
```

## App Directory Structure

```
app/
├── layout.tsx              ← Root layout (html, body, providers)
├── page.tsx                ← Home page (/)
├── loading.tsx             ← Global loading fallback
├── error.tsx               ← Global error boundary
├── not-found.tsx           ← 404 page
├── (auth)/                 ← Route group (no URL segment)
│   ├── login/page.tsx
│   └── register/page.tsx
├── (dashboard)/            ← Route group for authenticated pages
│   ├── layout.tsx          ← Shared sidebar/nav
│   ├── products/
│   │   ├── page.tsx
│   │   ├── loading.tsx
│   │   └── [id]/page.tsx
│   └── settings/page.tsx
└── api/
    └── webhooks/
        └── stripe/route.ts
```

### Key File Conventions

| File | Purpose | Renders when |
|------|---------|-------------|
| `page.tsx` | The actual page | Route matches |
| `layout.tsx` | Shared wrapper (persists across navigations) | Wraps children |
| `loading.tsx` | Suspense fallback | Page is loading |
| `error.tsx` | Error boundary (`"use client"` required) | Page throws error |
| `not-found.tsx` | 404 | `notFound()` called or route missing |

### Route Groups `(name)/`

Parentheses = no URL segment. Use for different layouts per section:
- `(auth)` → login/register with simple layout
- `(dashboard)` → authenticated pages with sidebar
- `(marketing)` → public pages with marketing header

## Protected Routes

**This project uses `proxy.ts` (not `middleware.ts`)** for session management. See `supabase/session-proxy-pattern` for the full pattern.

All routes under `/protected/*` are automatically protected. To add a new protected page, create it under `/protected/` (no extra auth code needed).

To make a route public (no login required), add it to the allow-list in `lib/supabase/proxy.ts`.

## Cache Components in Next.js 16.2

`'use cache'` is stable in Next.js 16 (enable via `cacheComponents: true` in `next.config.ts`).
Prefer it over `unstable_cache`, which is now deprecated.

| Concept | `'use cache'` (preferred) | `unstable_cache` (deprecated) |
|---------|---------------------------|-------------------------------|
| Scope | Function, component, or whole file via directive | `unstable_cache(fn, keyParts, opts)` wrapper |
| Key generation | Compiler-integrated, automatic from inputs | Manual `keyParts` array (drift-prone) |
| Lifecycle | `cacheLife()`, `cacheTag()`, `revalidateTag()`, `updateTag()` | `revalidate` option, `revalidateTag()` |
| `cookies()` / `headers()` inside | Runtime crash (must read outside and pass as args) | Same crash; `.claude/rules/no-cookies-in-cache-scope.md` covers it |
| Default profile | Stale 5min client, revalidate 15min server | None; explicit `revalidate` only |
| Persistent cache | `'use cache: remote'` (cross-instance, network roundtrip, platform fees) | Not available |
| Compliance escape hatch | `'use cache: private'` (cookies/headers OK inside) | Not available |

Migration rule: when touching a function still using `unstable_cache`, replace with `'use cache'`
in the same commit. Do not introduce `unstable_cache` in new code.

Reference: https://www.buildwithmatija.com/blog/nextjs-16-2-caching-unstable-cache-vs-use-cache.

## Boundary Enforcement (`server-only` / `client-only`)

Next.js 16 catches most server-on-client (and vice versa) imports at build time. The
`server-only` and `client-only` packages add an explicit, library-level guard for shared
modules in `lib/` or `packages/` where the file location does not signal the boundary.

```ts
// lib/payments/stripe.ts (must never reach the browser bundle)
import "server-only";

import Stripe from "stripe";
export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
```

Use `server-only` on any module that touches secrets, server SDKs (Stripe, Resend, service-role
Supabase client), or `cookies()`/`headers()`. Use `client-only` on modules that touch `window`,
`document`, `localStorage`, or browser-only SDKs. Both packages throw a clear build error if a
disallowed import path picks them up. Optional but recommended for `lib/` files.

## Rules

- **Server Components by default** (add "use client" only for interactivity)
- **Push "use client" down** (keep static wrappers as Server Components)
- **Route groups for layouts**: `(auth)`, `(dashboard)`, `(marketing)`
- **loading.tsx on data routes** (every page with fetching gets a skeleton)
- **error.tsx on critical routes** (always "use client", always offer retry)
- **Providers in root layout only** (never duplicate ThemeProvider, QueryProvider)
- **proxy.ts for auth** (not `middleware.ts`; see `supabase/session-proxy-pattern`). Redirect before the page renders, not inside components.
- **Prefer `'use cache'` over `unstable_cache`** (deprecated in 16.2). Never call `cookies()` or `headers()` inside a cache scope.
- **`server-only` / `client-only`** on shared `lib/` modules whose file location does not signal the boundary
- See also: `project-structure` for feature-first folder organization
- See also: `error-boundary-strategy` for component-level error boundaries
- See also: `async-ui-states` for loading/error/empty/success patterns
- See also: `supabase/session-proxy-pattern` for proxy.ts implementation
- See also: `.claude/rules/no-cookies-in-cache-scope.md` for the cookies-in-cache crash class
