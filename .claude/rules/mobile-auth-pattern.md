---
paths: ["apps/mobile/**/auth*", "apps/mobile/**/login*", "apps/mobile/**/sign-up*", "apps/mobile/lib/auth*"]
---

# Mobile Auth Pattern

When editing auth-related files in `apps/mobile/**`, enforce mobile-specific auth patterns.

## Trigger

Editing files matching `apps/mobile/**/auth*`, `apps/mobile/**/login*`, `apps/mobile/**/sign-up*`, or `apps/mobile/lib/auth*`.

## Required patterns

1. **Supabase client:** Must use `@pareto/db` (resolves to `client.native.ts` with expo-secure-store). Never import `@supabase/ssr`.
2. **No Server Actions:** Mobile has no `"use server"` directive. Auth calls go directly to `supabase.auth.*`.
3. **No `next/headers`:** Mobile has no cookie-based session. Session persists via expo-secure-store.
4. **Auth state:** Use `supabase.auth.onAuthStateChange()` in a React context provider. Never poll for session.
5. **Token refresh:** Handle `AppState` changes to refresh tokens when app returns from background.
6. **OAuth:** Must use PKCE flow via `expo-web-browser` + `expo-auth-session`. Never redirect to web callback URLs.
7. **Deep linking:** OAuth redirects must use the app's custom URL scheme (configured in `app.json` `expo.scheme`).

## Flag if detected

- `import { createClient } from '@supabase/ssr'` in mobile code
- `'use server'` directive in mobile code
- `cookies()` or `next/headers` import in mobile code
- `localStorage` usage (use expo-secure-store instead)

## Reference

- `agent-os/standards/frontend/mobile-auth-flow.md` (3-part pattern: getSession + onAuthStateChange + AppState)
- `agent-os/standards/frontend/expo-router-patterns.md`
- `docs/architecture/mobile/native-auth-flow.md`
