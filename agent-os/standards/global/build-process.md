# Build Process & Deployment Pipeline

## Environment Variables in Build

```bash
# NEXT_PUBLIC_ vars are BAKED INTO the build (can't change after deploy)
# Server-only vars are read at runtime (can change per deployment)
NEXT_PUBLIC_SUPABASE_URL=...      # Browser can see this (OK)
SUPABASE_SERVICE_ROLE_KEY=...     # Server-only (NEVER prefix with NEXT_PUBLIC_)
```

## Common Build Failures & Fixes

| Error | Cause | Fix |
|-------|-------|-----|
| `Type error: Property X does not exist` | TypeScript is stricter in build | Fix the type error (don't use `any`) |
| `Module not found: Can't resolve X` | Missing dependency or wrong import path | `pnpm add X` or fix the import path |
| `NEXT_PUBLIC_X is undefined` | Env var missing in build environment | Add to Vercel/CI env vars |
| `Build exceeded size limit` | Bundle too large | Check imports, use dynamic imports |
| `Prerender error` | Page with `getStaticProps` crashed | Fix data fetching or use ISR |

If `pnpm dev` works but `pnpm build` fails, the build is stricter -- check TypeScript errors, missing imports, or unconfigured env vars.

## Bundle Size Limits

```bash
# Next.js build output — rules of thumb:
# < 100 kB First Load  → Great
# 100-200 kB            → Acceptable
# > 200 kB              → Investigate (lazy load, split code)
```

## Build Caching

```bash
# Clear if build behaves oddly:
rm -rf .next && pnpm build

# CI: Vercel caches automatically
# GitHub Actions: use actions/cache with pnpm store
```

## Rules

- **Build must pass before merge** -- CI gate runs `pnpm build` on every PR
- **Check bundle sizes** -- investigate any route > 200 kB First Load
- **Env vars must exist** -- Zod validation catches missing vars at startup (see `env-management`)
- **Clear cache when confused** -- `rm -rf .next && pnpm build` solves most "works on my machine" issues
- **TypeScript errors = build errors** -- `strict: true` means the build catches more bugs
- **Never use `@ts-ignore`** -- fix type errors, don't suppress them
- See also: `deployment-basics` for environment promotion
- See also: `env-management` for variable configuration
