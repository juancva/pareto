---
TITLE: Web-Only File Inventory
AI_CONTEXT: Reference during monorepo migration. Lists every file that stays in apps/web/.
DEPENDENCIES: []
TECH: [nextjs]
---

# Web-Only File Inventory

Files that remain in `apps/web/` after monorepo migration. These use Next.js or browser-specific APIs.

## App Router (all routes)

- `app/**` (all route files, layouts, pages)

## Components

- `components/**` (all, including `components/ui/` shadcn primitives)

## Proxy and Server

- `proxy.ts` (Next.js session management)
- `lib/supabase/server.ts` (uses next/headers)
- `lib/supabase/service.ts` (server-only, service role key)

## Auth (server-side)

- `lib/auth/server-actions.ts` (Next.js "use server" directive)
- `lib/auth/guards.ts` (uses next/navigation redirect(), React cache())
- `lib/auth/redirect.ts` (web URL validation)
- `lib/auth/logout.ts` (browser Supabase client + window reset)

## Environment

- `lib/env.ts` (@t3-oss/env-nextjs)

## Observability (server)

- `lib/observability/posthog-server.ts` (posthog-node, server-only)

## Consent

- `lib/consent/` (localStorage + window.dispatchEvent)

## Email

- `lib/email/` (server-only Resend wrapper)

## Notifications (server)

- `lib/notifications/index.ts` (server-only RPC caller)

## Storage (browser-specific)

- `lib/storage/avatars.ts` (browser-image-compression, Web Workers)
- `lib/storage/avatars-server.ts` (Next.js server client)
- `lib/storage/file-actions.ts` (Next.js Server Actions)

## Hooks (web-only)

- `hooks/use-mobile.tsx` (CSS media query, browser-only)
