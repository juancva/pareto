# Session Proxy Pattern

This project uses `proxy.ts` (root level) instead of the standard `middleware.ts` for session management.

## Why proxy.ts, not middleware.ts

Supabase recommends this pattern for Vercel Fluid compute. The proxy:
1. Refreshes auth tokens on every request (keeps users logged in)
2. Redirects unauthenticated users to `/login`

## Critical rules

- **Never add code between `createServerClient(...)` and `getClaims()`** — causes random logouts
- **Always return `supabaseResponse` as-is** — if you create a new response, copy its cookies first
- **Use `getClaims()` in proxy** — reads JWT locally (no network call, fast)
- **Use `getUser()` in Server Actions/API routes** — validates with Supabase server (slow but fresh)

## getClaims() vs getUser()

| Method | Speed | When to use |
|---|---|---|
| `getClaims()` | Fast (no network) | proxy.ts, checking auth in Server Components |
| `getUser()` | Slow (network call) | Mutations, Server Actions where freshness matters |

## Adding public routes (no auth required)

Add the route to the `PUBLIC_ROUTES` array in `lib/supabase/proxy.ts`:

```ts
const PUBLIC_ROUTES = [
  "/",
  "/login",
  "/sign-up",
  "/forgot-password",
  "/update-password",
  "/sign-up-success",
  "/error",
  "/callback",
  "/confirm",
  "/pricing", // add your public routes here
];
```

> Auth pages live in an `(auth)` route group, so their URLs are at the root level (`/login` not `/auth/login`). The proxy uses an explicit `PUBLIC_ROUTES` array and redirects unauthenticated users to `/login`.

## If you need to add a custom redirect response

```ts
// ✅ Correct — copy cookies before redirecting
const url = request.nextUrl.clone();
url.pathname = "/login";
const redirectResponse = NextResponse.redirect(url);
supabaseResponse.cookies.getAll().forEach(cookie => {
  redirectResponse.cookies.set(cookie.name, cookie.value, cookie);
});
return redirectResponse;
```
