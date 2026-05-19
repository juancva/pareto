---
TITLE: Deployment Procedure
AI_CONTEXT: Load when deploying to production or configuring new environments.
DEPENDENCIES:
  - ./local-setup.md
TECH:
  - nextjs
  - supabase
---

# Deployment

## Platform

Vercel with Supabase Vercel Integration. The integration auto-assigns environment variables to the Vercel project.

## Build Configuration

- **Framework:** Next.js 16
- **Build command:** `next build` (via `pnpm build`)
- **Runtime config:** `cacheComponents: true` in `next.config.ts`

## Vercel (monorepo)

The Next.js app lives in **`apps/web`**. Vercel must install dependencies from the **repository root** so pnpm workspaces resolve.

| Vercel setting | Value |
| -------------- | ----- |
| Root Directory | `apps/web` |
| Install Command | `cd ../.. && pnpm install --frozen-lockfile` |
| Build Command | `next build` (default) |

Set the same variables as local development in **Project Settings > Environment Variables** (see root `.env.example` and `apps/web/.env.local`). Optional: connect the [Supabase Vercel integration](https://vercel.com/integrations/supabase) to sync project URL and API keys.

## Environment Promotion

| Environment | Branch | Supabase Project | Notes |
|-------------|--------|-----------------|-------|
| Development | local | Dev project | `apps/web/.env.local` (+ `apps/mobile/.env.local` for Expo) |
| Preview | PR branches | TBD | Vercel preview deployments |
| Production | main | TBD | Vercel production deployment |

## Deployment Checklist

- [ ] Environment variables set in Vercel dashboard
- [ ] Supabase project URL and keys match target environment
- [ ] Database migrations applied (when applicable)
- [ ] Edge Functions deployed (when applicable)
- [ ] Build succeeds without errors

## Related Standards

- Branch strategy: see [CLAUDE.md](../../CLAUDE.md) `## Development Workflow` section
- Squash-to-main script: [scripts/squash-to-main.sh](../../scripts/squash-to-main.sh)
