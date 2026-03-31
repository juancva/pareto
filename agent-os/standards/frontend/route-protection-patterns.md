# Route Protection Patterns

Protect routes at 3 independent layers: proxy (auth gate), layout (role gate), page (ownership gate). Each layer is independently bypassable if missing — do not rely on only one.

## The 3 Layers

```
Request
  → proxy.ts        (Layer 1: Is the user logged in? JWT check, no network)
    → layout.tsx    (Layer 2: Does the user have the required role? Server-validated)
      → page.tsx    (Layer 3: Does the user own this specific resource?)
```

Missing any layer creates a gap:

- No proxy: unauthenticated users reach auth-required pages.
- No layout: authenticated users without the required role reach admin pages by direct URL.
- No page ownership check: authenticated users access other users' data by guessing IDs.

## Layer 1 — Auth Gate (proxy.ts)

`proxy.ts` uses `getClaims()` (JWT-only, no network call) on every request. Add routes that require zero auth to `PUBLIC_ROUTES`:

```ts
const PUBLIC_ROUTES = ["/", "/login", "/sign-up", "/pricing"];

function isPublicRoute(pathname: string): boolean {
  return PUBLIC_ROUTES.some((r) => pathname === r || pathname.startsWith(`${r}/`));
}

// Everything not in PUBLIC_ROUTES redirects to /login if no valid JWT
if (!user && !isPublicRoute(pathname)) redirect("/login");
```

**Limitation:** `getClaims()` cannot detect banned/soft-deleted users. See `global/user-state-verification`.

## Layer 2 — Role Gate (layout.tsx)

Admin sections must verify role server-side in the layout before rendering any child page. A hidden nav link is NOT a gate.

```ts
// app/(app)/admin/layout.tsx
import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser() // getUser(), not getClaims()

  if (!user) redirect('/login')

  // Fetch role from DB or check JWT custom claim
  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  if (profile?.role !== 'admin') redirect('/portal/dashboard')

  return <>{children}</>
}
```

**Why `getUser()` here:** Banned/deactivated users must not reach admin. `getClaims()` would let them through until JWT expiry.

## Layer 3 — Ownership Gate (page.tsx)

For pages that display user-owned resources, verify the user owns the specific record before rendering:

```ts
// app/(app)/portal/invoices/[id]/page.tsx
export default async function InvoicePage({ params }: { params: { id: string } }) {
  const supabase = await createClient()
  const { data: invoice } = await supabase
    .from('invoices')
    .select('id, user_id, ...')
    .eq('id', params.id)
    .single()

  // RLS handles the SELECT — if invoice is null, user doesn't own it or it doesn't exist
  if (!invoice) notFound()

  return <InvoiceDetail invoice={invoice} />
}
```

RLS is the actual enforcement layer here. The `notFound()` call provides the UX — without it, React would crash or render empty.

## Anti-Patterns

```ts
// ❌ Client-side role check — user can edit their localStorage/cookies
if (user.role !== 'admin') return null // page still rendered in HTML

// ❌ Hiding the nav link is not a gate
{user.role === 'admin' && <Link href="/admin">Admin</Link>}
// Direct URL /admin still works for any authenticated user

// ❌ getClaims() in layout for admin check — banned user window
const { data } = await supabase.auth.getClaims()
if (data?.claims?.role !== 'admin') redirect('/')
```

## Rules

- Every route NOT in `PUBLIC_ROUTES` is auth-gated automatically by proxy.
- Every section with a required role gets its own `layout.tsx` with a server-side role check.
- Role checks in layouts always use `getUser()`, not `getClaims()`.
- RLS is the ownership enforcement layer. Page components handle `notFound()` when RLS returns null.
- Never use client components as route gates — they can be bypassed and render empty rather than redirect.

See also: `global/user-state-verification`, `global/server-actions-security`, `supabase/rls-pragmatic`, `supabase/session-proxy-pattern`
