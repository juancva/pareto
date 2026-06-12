---
TITLE: Auth Flow State Diagram
AI_CONTEXT: Load when modifying auth behavior, adding new auth methods, or debugging auth issues.
DEPENDENCIES:
  - ../../architecture/technical-inventory/routes.md
  - ../../features/auth/password-auth.md
TECH: [supabase]
---

# Auth Flow

## State Diagram

```
                    +------------------+
                    |     Visitor      |
                    |   (no session)   |
                    +--------+---------+
                             |
               +-------------+-------------+
               v             v             v
      +--------+---+ +------+------+ +----+----------+
      |   /login   | |  /sign-up  | | /forgot-      |
      |             | |            | | password      |
      +------+------+ +------+-----+ +------+--------+
             |              |               |
    signInWithPassword   signUp    resetPasswordForEmail
             |              |               |
             |         +----v-----+   +-----v-------+
             |         | sign-up- |   | Check email |
             |         | success  |   | (success    |
             |         | (check   |   |  page)      |
             |         |  email)  |   +-----+-------+
             |         +----+-----+         |
             |              |          Email link
             |         Email link      (type=recovery)
             |         (type=signup)        |
             |              |          +----v-----------+
             |         +----v-----+    | /update-       |
             |         | /confirm |    | password       |
             |         | (verifyOtp)   | (updateUser)   |
             |         +----+-----+    +----+-----------+
             |         +----+-----+         |
             |              |               |
             v              v               v
      +-----+------------------------------+------+
      |            /protected                      |
      |      (authenticated, has session)          |
      +-------------------+------------------------+
                          |
                    signOut (LogoutButton)
                          |
                          v
                   +------+------+
                   |   /login    |
                   +-------------+
```

## Key Rules

1. **Proxy runs on every request** (except static assets). Calls `getClaims()` (JWT-only, no network call) to refresh the session. Never use `getUser()` in middleware -- it makes a network call on every request.

2. **Public routes:** Defined in `PUBLIC_ROUTES` array in `lib/supabase/proxy.ts`: `/`, `/login`, `/sign-up`, `/forgot-password`, `/update-password`, `/sign-up-success`, `/error`, `/callback`, `/confirm`, `/logout`. Everything else redirects unauthenticated users to `/login`.

3. **Email confirmation required** for sign-up. The `emailRedirectTo` in sign-up form points to the app origin, which then hits `/confirm`.

4. **OTP verification** at `/confirm` (file: `app/(auth)/confirm/route.ts`) handles both `signup` and `recovery` token types via `verifyOtp({ type, token_hash })`.

5. **Password reset** uses magic link with `type=recovery`, landing at `/update-password` where `updateUser({ password })` is called.

6. **Auth error page** at `/error` (file: `app/(auth)/error/page.tsx`, distinct from root `app/error.tsx` error boundary) shows the error message from query params. Known improvement: should sanitize raw error messages.

7. **All auth forms** follow the same client-side pattern: `useState` for fields/error/loading, `createClient()` (browser), try/catch with `router.push()` on success.

## Related Standards

- See `.claude/skills/project-standards/reference/supabase-rpc-rls.md`
- See `~/.claude/skills/standards/reference/security-principles.md`

## Related Patterns

**Edge Function calls:** All authenticated Edge Function calls must refresh the session token first. See `.claude/skills/project-standards/reference/backend-layers.md` (Client-Side Auth Pattern section).
