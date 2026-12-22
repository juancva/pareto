---
TITLE: Monorepo Topology
AI_CONTEXT: Load when understanding workspace structure, adding new packages, or debugging workspace imports. Reference for package purposes and dependency graph.
DEPENDENCIES:
  - ../../pnpm-workspace.yaml
  - ../../turbo.json
TECH: [nextjs]
---

# Monorepo Topology

## Workspace Layout

```
pareto/
  apps/
    web/          @repo/web      Next.js 16 (App Router)
  packages/
    config/       @repo/config   TS base configs
    db/           @repo/db       Supabase client + error helpers
    hooks/        @repo/hooks    TanStack Query hooks (universal)
    types/        @repo/types    Database types, auth types, DTOs
    utils/        @repo/utils    cn(), formatters (universal)
    validators/   @repo/validators  Zod v4 schemas (universal)
  supabase/       Migrations, edge functions, seed (shared infra, at root)
  pnpm-workspace.yaml
  turbo.json
```

pnpm-workspace.yaml patterns: `apps/*` and `packages/*`. Node linker: hoisted.

---

## Package Purposes

| Package | Purpose | Platform | Consumers |
|---|---|---|---|
| `@repo/config` | Shared TS configs | Any | All packages and apps |
| `@repo/types` | `database.types.ts` (Supabase gen), auth types, DTO interfaces | Any | `@repo/db`, `@repo/hooks`, `apps/web` |
| `@repo/db` | Supabase client factory and error helpers | Web | `@repo/hooks`, `apps/web` |
| `@repo/hooks` | TanStack Query hooks wrapping RPC calls; universal, no renderer deps | Any | `apps/web` |
| `@repo/utils` | `cn()`, `initials()`, date/string formatters | Any | `apps/web`, other packages |
| `@repo/validators` | Zod schemas for shared validation (forms, RPC params) | Any | `apps/web`, `@repo/hooks` |

---

## Dependency Graph

```
@repo/config
  (no internal deps — base layer)

@repo/types
  (no internal deps — depends only on @supabase/supabase-js types)

@repo/utils
  (no internal deps)

@repo/validators
  (no internal deps — only zod)

@repo/db
  depends on: @repo/types

@repo/hooks
  depends on: @repo/db, @repo/types, @repo/validators

apps/web  (@repo/web)
  depends on: @repo/hooks, @repo/db, @repo/types,
              @repo/utils, @repo/validators, @repo/config
```

Dependencies flow inward only. No package imports from `apps/`. `@repo/hooks` is the thickest shared layer; apps mostly consume hooks, not raw db clients directly.

---

## Supabase client package

`packages/db` files:

| File | Used by | What it does |
|---|---|---|
| `src/types.ts` | Type consumers (`@repo/db/types`) | Shared TypeScript interfaces only |
| `src/client.web.ts` | `apps/web`, `@repo/hooks` | `createBrowserClient` via `@supabase/ssr` (cookie-based) |
| `src/errors.ts` | All consumers | Shared error helpers |

Rule: never import `@supabase/ssr` directly from `packages/**`. Only `packages/db/src/client.web.ts` may use it.

---

## Structure Lock Contract

### Frozen paths (do not rename or move)

| Path | Why frozen |
|---|---|
| `apps/web/` | Next.js app; Turbo pipeline target `@repo/web` |
| `packages/{config,db,hooks,types,utils,validators}/` | All six packages are imported by name in `apps/web`; renaming breaks consumers |
| `supabase/` at repo root | Supabase CLI expects migrations here; not inside any app |
| `pnpm-workspace.yaml` | Changing patterns breaks workspace resolution |

### Safe to change

- Internal files within any package (refactors, new exports)
- New packages under `packages/*` (must follow naming rules below)
- New apps under `apps/*`
- Adding new exports to existing packages (additive, not breaking)
- `turbo.json` pipeline additions (append only is safe; removing tasks breaks CI)

---

## Adding a New Package

1. Create `packages/<name>/` directory.
2. Add `package.json` with scope name `@repo/<name>`, `"private": true`, and explicit `exports` field.
3. Add `tsconfig.json` extending `@repo/config/tsconfig.base.json`.
4. Register in any consuming app's `package.json` dependencies as `"@repo/<name>": "workspace:*"`.
5. Run `pnpm install` from repo root to link the workspace.
6. Add a `build` script if the package needs compilation; register it in `turbo.json` pipeline.

Forbidden imports inside `packages/**`: `next`, `next/headers`, `next/navigation`, `react-dom`, `posthog-js`, `posthog-node`, browser globals (`window`, `document`, `localStorage`). See `.claude/rules/monorepo-import-guard.md`.

---

## Adding a New App

1. Create `apps/<name>/` directory with its own `package.json` (name `@repo/<name>`).
2. It is automatically included by `apps/*` in `pnpm-workspace.yaml` — no workspace file edit needed.
3. Add to `turbo.json` pipeline if it needs Turbo caching.
4. Env vars: use `NEXT_PUBLIC_*` for Next.js apps.
5. Apps may import any `@repo/*` package; packages must never import from apps.
6. Run `pnpm install` from repo root.
