---
TITLE: Authentication (hub)
AI_CONTEXT: Load FIRST when orienting to any auth work in this template. Index of every auth flow with implementation status, entry component, and link to the deep doc.
DEPENDENCIES:
  - ../../context/domain-rules/auth-flow.md
  - ../../architecture/technical-inventory/components.md
  - ../../database/supabase-foundation.md
TECH: [supabase, nextjs]
STATUS: implemented (partial coverage)
---

# Authentication

Hub doc for the auth surface of this template. Every flow below has its own deep doc; this file is the entry index. Use it to pick where to dig.

## User stories

- As a **new visitor**, I want to sign up with email + password, so I can create an account quickly without OAuth setup on my end.
- As a **new visitor**, I want to sign up with a single OAuth click (Google, GitHub, or Apple), so I can authenticate without creating a new password.
- As a **returning user**, I want a passwordless magic link, so I can log in without remembering my password.
- As a **user who forgot my password**, I want a reset link delivered to my inbox and a guided update screen, so I can recover access in under a minute.
- As an **admin**, I want role-based redirect after login (admin -> `/admin/users`, regular -> default route), so I land in the right surface without a manual jump.
- As a **fork maintainer**, I want auth providers gated by env vars and OAuth buttons that auto-hide when unconfigured, so the template runs out of the box even without OAuth credentials.

## Journey map: password sign-up (happy path)

```
+--------------+    +---------------+    +-----------------+    +------------------+
|  /sign-up    | -> | sign-up-form  | -> | supabase.auth   | -> | confirm email    |
|  (route)     |    | (RHF + Zod)   |    | .signUp()       |    | sent (screen)    |
+--------------+    +---------------+    +-----------------+    +------------------+
                                                                         |
                                                                         v
                                                               +-------------------+
                                                               |  user clicks      |
                                                               |  email link       |
                                                               +-------------------+
                                                                         |
                                                                         v
+------------------+    +------------------+    +---------------------+
|  role-based      | <- |  get_my_profile  | <- |  /auth/confirm      |
|  redirect        |    |  RPC             |    |  (verify token)     |
+------------------+    +------------------+    +---------------------+
        |
        +--> admin       -> /admin/users
        +--> regular     -> DEFAULT_AUTHENTICATED_ROUTE
```

Failure branches: email already registered -> inline form error; token expired -> `/error` route with retry CTA; RPC failure on role lookup -> fall back to default route (login still succeeds).

Mobile equivalent: same confirm-and-redirect flow via Expo PKCE; OAuth uses `expo-web-browser` + deep link back to the app. See [`.claude/skills/project-standards/reference/mobile.md`](.claude/skills/project-standards/reference/mobile.md) and the mobile coverage note in the Tests section below.

## Status at a glance

| Flow | Status | Where it lives | Deep doc |
| ---- | ------ | -------------- | -------- |
| Password (email + password) | implemented | `apps/web/components/auth/*` forms; `apps/web/app/(auth)/*` routes | [`password-auth.md`](./password-auth.md) |
| OAuth (Apple, GitHub, Google) | implemented (provider config gated by env) | `apps/web/components/auth/oauth-buttons.tsx`; callback in `apps/web/app/(auth)/callback/route.ts` | [`oauth/`](./oauth/) |
| Magic link (passwordless) | implemented | `apps/web/components/auth/magic-link-form.tsx`; confirm route shared with password reset | [`magic-link/`](./magic-link/) |
| MFA (TOTP + backup codes) | not-implemented | scaffold-only; ships as docs and shadcn primitives, no enrollment UI | [`mfa/`](./mfa/) |
| Session management | not-implemented as a UI surface | proxy pattern is implemented and battle-tested; this folder documents the "kick-out" and refresh strategies for forks that ship session UI later | [`session/`](./session/) |

## Forms and components

All auth forms are client components (`useState` + browser `createClient()`). They live in `apps/web/components/auth/`:

- `login-form.tsx`
- `sign-up-form.tsx`
- `forgot-password-form.tsx`
- `update-password-form.tsx`
- `magic-link-form.tsx`
- `oauth-buttons.tsx`
- `logout-button.tsx`

Shared password UX primitives (used across sign-up, password reset, and the Account Security tab):

- `password-input.tsx` (eye toggle)
- `password-strength-meter.tsx`
- `password-requirements-checklist.tsx`

All forms use `react-hook-form` + Zod v4 with shared schemas in `apps/web/lib/auth/schemas.ts`.

## Sessions and protection

Session enforcement lives in `apps/web/lib/supabase/proxy.ts` (Next.js 16 proxy pattern). Five Supabase client variants exist for different runtimes; never share a global client. Public routes are gated by `PUBLIC_ROUTES` (prefix match) and `PUBLIC_FILES` (exact match) in the same file.

Canonical session details: [`session/proxy-pattern.md`](./session/proxy-pattern.md).

## Role-based redirect after login

After `signInWithPassword`, `login-form.tsx` calls `get_my_profile` RPC to resolve the user's `app_role`. Admins go to `/admin/users`; standard users go to `DEFAULT_AUTHENTICATED_ROUTE`. Falls back to default on RPC error.

Source of truth: [`../../context/domain-rules/auth-flow.md`](../../context/domain-rules/auth-flow.md).

## Account management (post-auth)

Account-scoped flows (profile, email change, password change, sessions list, danger zone, files, notifications) live under `/portal/account` and are documented in [`../account/`](../account/), not here. This hub covers only the pre-authenticated and at-login surface.

## Tests

- Unit + integration tests live in `apps/web/tests/unit/auth/` (password schemas, redirect-by-role, callback route, server actions, form guards).
- Mobile auth screens (login, sign-up, forgot-password, OAuth PKCE) have RNTL coverage under `apps/mobile/`.
- Gap: OAuth callback has no end-to-end test. Pre-deploy gate: `pnpm test:critical`.
- Tier definitions, commands, and gap list: [`../../qa/testing-strategy.md`](../../qa/testing-strategy.md).

## Related ADRs

- ADR-0085: consent audit table (sign-up T&C feature flag)
- ADR-0086: site header + `(account)` route group
- Plus: any ADR under [`../../decisions/`](../../decisions/) tagged `auth` or `security`.

## When to use which deep doc

- Sign-up, login, or password reset forms -> [`password-auth.md`](./password-auth.md)
- Adding a new OAuth provider -> [`oauth/`](./oauth/)
- Debugging a magic link redirect -> [`magic-link/`](./magic-link/)
- Implementing MFA in a fork -> [`mfa/`](./mfa/) (scaffold + plan, not shipped)
- Touching `proxy.ts` or session refresh -> [`session/proxy-pattern.md`](./session/proxy-pattern.md) and [`session/refresh-strategy.md`](./session/refresh-strategy.md)
