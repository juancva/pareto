---
TITLE: Proxy Pattern (proxy.ts)
AI_CONTEXT: Load when implementing or editing proxy.ts, session refresh, or public route/file bypass logic. Critical for SEO-file bypassing.
DEPENDENCIES:
  - ../README.md
TECH: [supabase, nextjs]
STATUS: active
---

# Proxy Pattern (proxy.ts)

Next.js 16 uses `proxy.ts` at the root (NOT `middleware.ts`) to refresh Supabase sessions. This approach is required for Fluid Compute compatibility.

## Core rules

- **NEVER use a global Supabase client.** Create a new client per request (Fluid Compute compatibility).
- **No code between `createServerClient()` and `getClaims()`.** The cookie-handling contract must be unbroken.
- **Always return `supabaseResponse` with cookies.** Never return a plain `NextResponse`; cookies won't propagate.

## PUBLIC_ROUTES vs PUBLIC_FILES

| Constant | Match type | Used for |
|---|---|---|
| `PUBLIC_ROUTES` | Prefix match | Auth pages: `/login`, `/sign-up`, `/forgot-password`, etc. |
| `PUBLIC_FILES` | Exact match | SEO files: `/robots.txt`, `/sitemap.xml`, `/manifest.json` |

**CRITICAL:** Missing `PUBLIC_FILES` silently 307-redirects SEO files to `/login`. Crawlers do not follow 307s. Always include exact-match entries for SEO files.

## Five Supabase client variants

| Variant | File | When to use |
|---|---|---|
| Browser | `lib/supabase/client.ts` | Client components, browser-only |
| Server | `lib/supabase/server.ts` | Server components, Route Handlers |
| Proxy | `lib/supabase/proxy.ts` | Session refresh (called from proxy.ts) |
| Service | `lib/supabase/service.ts` | Admin operations, bypasses RLS |
| Mobile | `packages/db/client.native.ts` | Expo (expo-secure-store, singleton OK) |

Web: new client per request. Mobile: singleton OK.

## Side effects (extensions added after session refresh)

After session validation, `proxy.ts` runs these fire-and-forget side effects. They MUST come after `getClaims()` and only when `user` exists:

| Side effect | Condition | Purpose |
|---|---|---|
| `supabase.rpc("touch_user_activity")` | `user && !isPublicRoute && !isApiRoute` | Updates `user_activity.last_active_at` for last-active tracking in admin portal. RPC self-throttles in SQL (1 write/min max). Errors logged with `console.warn`, never bubble up. |

**Rule for adding new side effects:** fire-and-forget only (`void promise.then(...)`), never `await` (would add request latency for every user). Guard conditions explicitly. Errors must be silent. See `docs/features/admin/user-activity-tracking.md` for the full design.

## Reference

- Rule: `.claude/rules/proxy-public-files.md` (PUBLIC_FILES protection)
- Standard: `.claude/skills/project-standards/reference/supabase-rpc-rls.md`
- Feature: `docs/features/admin/user-activity-tracking.md` (last-active side effect)
