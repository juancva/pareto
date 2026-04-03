---
ID: ADR-0051
TITLE: Monorepo Structure (Turborepo + pnpm Workspaces)
AI_CONTEXT: Load when configuring workspaces, adding packages, or troubleshooting monorepo build/resolution issues
DEPENDENCIES:
  [
    "decisions/0050-react-native-adoption-expo.md",
    "decisions/0052-universal-code-sharing-patterns.md",
  ]
TECH: [nextjs, expo, turborepo]
---

# ADR-0051: Monorepo Structure (Turborepo + pnpm Workspaces)

## Status

Accepted (2026-04-01)

## Context

Blueprint needs to share code between a Next.js web app and an Expo mobile app. A single-package structure cannot support two entry points with different bundlers, env var prefixes, and platform-specific dependencies. A monorepo with shared packages is the standard solution.

## Decision

Use **Turborepo + pnpm workspaces**. Package scope: `@blueprint/*`.

### Structure

```
apps/
  web/          # Next.js (moved from repo root)
  mobile/       # Expo (Expo Router v4)
packages/
  config/       # Shared config (env, constants)
  types/        # Generated Supabase types + shared interfaces
  validators/   # Zod schemas, shared validation
  utils/        # clsx, tailwind-merge, shared helpers
  db/           # Supabase client (platform-resolved, see ADR-0052)
  hooks/        # React Query hooks (shared business logic)
supabase/       # Stays at repo root (shared DB, migrations, seed)
```

### Package dependency graph

```
config ──────────────────────── (no deps)
types ───────────────────────── (no deps)
validators ──────────────────── types
utils ───────────────────────── (clsx, tailwind-merge)
db ──────────────────────────── types, config
hooks ───────────────────────── db, types, utils
```

### Env vars

Each app has its own `.env.local`. Web uses `NEXT_PUBLIC_*` prefix, mobile uses `EXPO_PUBLIC_*`. Shared packages read values passed from the app layer (never read env directly).

### Type generation

`supabase gen types` outputs to `packages/types/database.ts`. Both apps consume types from `@blueprint/types`.

## Consequences

- All `pnpm` commands need `--filter` for app-specific work (e.g., `pnpm --filter @blueprint/web dev`).
- Turborepo caches builds across packages, speeding up CI.
- `supabase/` at the repo root is shared by both apps (single source of truth for schema).
- Migration from single-package to monorepo requires moving the existing Next.js app into `apps/web/` and updating all import paths.
- New `pnpm dev:start` script must orchestrate both apps or accept a `--filter` flag.
