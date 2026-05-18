---
TITLE: Monorepo Topology
AI_CONTEXT: Load when understanding workspace structure, adding new packages, or debugging cross-platform imports. Reference for package purposes, dependency graph, and platform resolution.
DEPENDENCIES:
  - ../../pnpm-workspace.yaml
  - ../../turbo.json
TECH: [nextjs, expo]
---

# Monorepo Topology

## Workspace Layout

```
pareto/
  apps/
    web/          @pareto/web      Next.js 16 (App Router)
    mobile/       @pareto/mobile   Expo SDK 55 (Expo Router)
  packages/
    config/       @pareto/config   Tailwind tokens, TS base configs
    db/           @pareto/db       Supabase clients (platform-split)
    hooks/        @pareto/hooks    TanStack Query hooks (universal)
    types/        @pareto/types    Database types, auth types, DTOs
    utils/        @pareto/utils    cn(), formatters (universal)
    validators/   @pareto/validators  Zod v4 schemas (universal)
  supabase/       Migrations, edge functions, seed (shared infra, at root)
  pnpm-workspace.yaml
  turbo.json
```

pnpm-workspace.yaml patterns: `apps/*` and `packages/*`. Node linker: hoisted.

---

## Package Purposes

| Package | Purpose | Platform | Consumers |
|---|---|---|---|
| `@pareto/config` | Tailwind preset, shared TS configs (`tsconfig.base.json`) | Any | All packages and apps |
| `@pareto/types` | `database.types.ts` (Supabase gen), auth types, DTO interfaces | Any | `@pareto/db`, `@pareto/hooks`, both apps |
| `@pareto/db` | Supabase client factory; platform-split via `.web.ts`/`.native.ts` | Web + Native (split) | `@pareto/hooks`, `apps/web`, `apps/mobile` |
| `@pareto/hooks` | TanStack Query hooks wrapping RPC calls; universal, no renderer deps | Any | Both apps |
| `@pareto/utils` | `cn()`, `initials()`, date/string formatters | Any | Both apps, other packages |
| `@pareto/validators` | Zod schemas for shared validation (forms, RPC params) | Any | Both apps, `@pareto/hooks` |
| `@pareto/ui` | UI component strategy stub. Web uses shadcn/ui, mobile uses react-native-reusables; shared design tokens flow via `@pareto/config`. No exports yet. | Any (stub) | — |

---

## Dependency Graph

```
@pareto/config
  (no internal deps — base layer)

@pareto/types
  (no internal deps — depends only on @supabase/supabase-js types)

@pareto/utils
  (no internal deps)

@pareto/validators
  (no internal deps — only zod)

@pareto/db
  depends on: @pareto/types

@pareto/hooks
  depends on: @pareto/db, @pareto/types, @pareto/validators

apps/web  (@pareto/web)
  depends on: @pareto/hooks, @pareto/db, @pareto/types,
              @pareto/utils, @pareto/validators, @pareto/config

apps/mobile  (@pareto/mobile)
  depends on: @pareto/hooks, @pareto/db, @pareto/types,
              @pareto/utils, @pareto/validators, @pareto/config
```

Dependencies flow inward only. No package imports from `apps/`. `@pareto/hooks` is the thickest shared layer; apps mostly consume hooks, not raw db clients directly.

---

## Platform Resolution

`packages/db` ships two client implementations and one shared type file:

| File | Used by | What it does |
|---|---|---|
| `src/client.ts` | Type consumers (`@pareto/db/types`) | Shared TypeScript interfaces only |
| `src/client.web.ts` | Next.js, browsers | `createBrowserClient` / `createServerClient` via `@supabase/ssr` (cookie-based) |
| `src/client.native.ts` | Expo / React Native | Supabase client with `expo-secure-store` adapter (no cookies) |
| `src/errors.ts` | All consumers | Shared error helpers |

`package.json` exports field:

```json
{
  ".": {
    "react-native": "./src/client.native.ts",
    "browser": "./src/client.web.ts",
    "default": "./src/client.web.ts"
  },
  "./errors": "./src/errors.ts",
  "./types": "./src/client.ts"
}
```

**Metro (Expo):** resolves the `react-native` export condition automatically. Never sees `@supabase/ssr` or cookie APIs.

**Next.js / webpack:** resolves the `browser` or `default` condition. Gets the SSR-capable cookie-bound client.

Rule: never import `@supabase/ssr` directly from `packages/**`. Only `packages/db/src/client.web.ts` may use it.

---

## Structure Lock Contract

### Frozen paths (do not rename or move)

| Path | Why frozen |
|---|---|
| `apps/web/` | Next.js app; Turbo pipeline target `@pareto/web` |
| `apps/mobile/` | Expo app; EAS build expects this path |
| `packages/{config,db,hooks,types,utils,validators}/` | All six packages are imported by name in both apps; renaming breaks consumers |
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
2. Add `package.json` with scope name `@pareto/<name>`, `"private": true`, and explicit `exports` field.
3. Add `tsconfig.json` extending `@pareto/config/tsconfig.base.json`.
4. If the package needs platform-split: create `.web.ts` and `.native.ts` source files; declare both in `exports` with `react-native` condition first.
5. Register in any consuming app's `package.json` dependencies as `"@pareto/<name>": "workspace:*"`.
6. Run `pnpm install` from repo root to link the workspace.
7. Add a `build` script if the package needs compilation; register it in `turbo.json` pipeline.

Forbidden imports inside `packages/**`: `next`, `next/headers`, `next/navigation`, `react-dom`, `posthog-js`, `posthog-node`, browser globals (`window`, `document`, `localStorage`). See `.claude/rules/monorepo-import-guard.md`.

---

## Adding a New App

1. Create `apps/<name>/` directory with its own `package.json` (name `@pareto/<name>`).
2. It is automatically included by `apps/*` in `pnpm-workspace.yaml` — no workspace file edit needed.
3. Add to `turbo.json` pipeline if it needs Turbo caching.
4. Env vars: use `NEXT_PUBLIC_*` for Next.js apps, `EXPO_PUBLIC_*` for Expo apps.
5. Apps may import any `@pareto/*` package; packages must never import from apps.
6. Run `pnpm install` from repo root.
