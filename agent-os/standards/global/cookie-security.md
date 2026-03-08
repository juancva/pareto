# Cookie Security & Token Storage

Never store auth tokens in localStorage. Use httpOnly cookies for security.

> **Analogía:** localStorage es como dejar la llave de tu casa debajo del tapete — cualquier script malicioso (XSS) la puede agarrar. Una cookie httpOnly es como una cerradura que solo el servidor puede abrir — aunque un ladrón entre a tu casa, no puede copiar la llave.

## Token Storage: Where to Put What

| Storage | Access | XSS vulnerable | Use for |
|---------|--------|----------------|---------|
| `httpOnly cookie` | Server only | No (JS can't read it) | Auth tokens, session IDs |
| `cookie` (no httpOnly) | JS + Server | Yes | UI preferences, theme |
| `localStorage` | JS only | Yes | Non-sensitive settings |
| `sessionStorage` | JS only (tab) | Yes | Temporary form state |

## Supabase Auth Cookies

```ts
// Supabase handles cookies automatically with @supabase/ssr
// You DON'T need to manually set cookies — the SDK does it

// Server-side (Next.js App Router)
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

export function createClient() {
  const cookieStore = cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (cookiesToSet) => {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        },
      },
    }
  );
}
```

## Cookie Attributes Explained

```
Set-Cookie: session=abc123;
  HttpOnly;        ← JS cannot read (protects from XSS)
  Secure;          ← Only sent over HTTPS
  SameSite=Lax;    ← Not sent in cross-site requests (CSRF protection)
  Path=/;          ← Available on all paths
  Max-Age=604800;  ← Expires in 7 days
```

| Attribute | What it does | Always use? |
|-----------|-------------|-------------|
| `HttpOnly` | JavaScript can't access the cookie | Yes, for auth tokens |
| `Secure` | Cookie only sent over HTTPS | Yes in production |
| `SameSite=Lax` | Protects against CSRF attacks | Yes (Lax is the default) |
| `Max-Age` | When the cookie expires | Yes, set reasonable expiry |
| `Domain` | Which domain can read it | Only if you need subdomains |

## Common Mistakes

```ts
// BAD: storing JWT in localStorage (XSS can steal it)
localStorage.setItem('token', jwt);

// BAD: non-httpOnly cookie (XSS can read it)
document.cookie = `token=${jwt}`;

// GOOD: let Supabase SSR handle it (httpOnly by default)
// The @supabase/ssr package sets httpOnly cookies automatically

// BAD: wildcard SameSite=None (allows cross-site, needs Secure)
// Only use SameSite=None if you have a legitimate cross-origin need
```

## Rules

- **Never store auth tokens in localStorage** — use httpOnly cookies (Supabase SSR does this)
- **Always use Secure flag in production** — cookies only over HTTPS
- **SameSite=Lax is the default** — don't change unless you have cross-origin needs
- **Set Max-Age** — don't create cookies that last forever
- **Use @supabase/ssr** for Supabase + Next.js — it handles cookie management correctly. For other stacks, use framework-specific session management (NextAuth, Lucia, etc.)
- **Session cookies for auth, localStorage for preferences** — separate sensitive from non-sensitive
- **sessionStorage persists across login/logout** within the same tab — clear user-specific state on auth state change to prevent data leaking between users
- See also: `security-first` for general security practices
- See also: `auth-listener-sync-only` for auth state management
