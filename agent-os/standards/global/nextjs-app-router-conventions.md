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

All routes under `/protected/*` are automatically protected. To add a new protected page, create it under `/protected/` — no extra auth code needed.

To make a route public (no login required), add it to the allow-list in `lib/supabase/proxy.ts`.

## Rules

- **Server Components by default** — add "use client" only for interactivity
- **Push "use client" down** — keep static wrappers as Server Components
- **Route groups for layouts** — `(auth)`, `(dashboard)`, `(marketing)`
- **loading.tsx on data routes** — every page with fetching gets a skeleton
- **error.tsx on critical routes** — always "use client", always offer retry
- **Providers in root layout only** — never duplicate ThemeProvider, QueryProvider
- **Middleware for auth** — redirect before the page renders, not inside components
- See also: `project-structure` for feature-first folder organization
- See also: `error-boundary-strategy` for component-level error boundaries
- See also: `async-ui-states` for loading/error/empty/success patterns
