# Monorepo Conventions: Turborepo + pnpm Workspaces

Consistent structure and tooling for monorepo projects using Turborepo and pnpm workspaces.

## Workspace Structure

```
root/
├── apps/
│   ├── web/              # Next.js app
│   └── mobile/           # Expo app
├── packages/
│   ├── config/           # Shared TS/ESLint configs
│   ├── types/            # Pure TypeScript types
│   ├── validators/       # Zod schemas
│   ├── utils/            # Shared utilities
│   ├── db/               # Supabase client (platform-resolved)
│   └── hooks/            # TanStack Query hooks
├── supabase/             # Shared by all apps (NOT inside any app)
├── pnpm-workspace.yaml
├── turbo.json
└── package.json          # devDependencies only
```

## Rules

- **Scope naming:** All workspace packages use `@blueprint/*` scope. Forks rename the scope to match their project.
- **Workspace declaration:** `pnpm-workspace.yaml` declares `apps/*` and `packages/*`.
- **Root package.json:** devDependencies only (turbo, typescript, eslint). No app-level deps at root.
- **Workspace protocol:** Packages reference each other via `"@blueprint/types": "workspace:*"` in package.json. Never use file paths or version numbers for internal packages.
- **Supabase directory:** Stays at repo root. Shared by all apps, never duplicated inside an app.
- **Type generation:** `supabase gen types` outputs to `packages/types/database.types.ts` (single source of truth).

## Turbo Pipeline

```jsonc
// turbo.json
{
  "tasks": {
    "build": {
      "dependsOn": ["^build"], // upstream packages build first
      "outputs": [".next/**", "dist/**"],
    },
    "dev": {
      "persistent": true,
      "cache": false,
    },
    "lint": {}, // runs in parallel, no dependencies
    "test": {}, // runs in parallel, no dependencies
  },
}
```

- `build` depends on `^build` (upstream first). Always declare `outputs` for build tasks.
- `dev` is persistent with `cache: false`.
- `lint` and `test` run in parallel with no dependency chain.

## Filtering

App-specific commands use the `--filter` flag:

```bash
pnpm --filter @blueprint/web dev
pnpm --filter @blueprint/mobile start
pnpm --filter @blueprint/validators test
```

Never `cd` into an app directory to run commands. Always run from root with `--filter`.

## Package Requirements

Every package needs three files:

```jsonc
// package.json
{
  "name": "@blueprint/types",
  "version": "0.0.0",
  "exports": { ".": "./index.ts" },
}
```

```jsonc
// tsconfig.json — extends shared config
{
  "extends": "@blueprint/config/tsconfig.base.json",
}
```

```ts
// index.ts — barrel export (public API)
export type { User, Profile } from "./user";
```

## Config Packages with Raw TypeScript Exports

`packages/config` exports `.ts` files directly without a build step:

```jsonc
// packages/config/package.json
{
  "exports": {
    "./tailwind/tokens": "./tailwind/tokens.ts",   // raw TS, no dist/
    "./typescript/base": "./typescript/base.json",
    "./typescript/react": "./typescript/react.json"
  }
}
```

Consumers must have TypeScript transform capability:

| Consumer | Can import raw .ts? | Notes |
|----------|-------------------|-------|
| Next.js (`apps/web`) | Yes | Next.js transpiles workspace packages |
| Metro (`apps/mobile`) | Yes | Metro handles .ts natively |
| Vite apps | Yes | Vite handles .ts natively |
| Jest (without jest-expo or ts-jest) | No | Requires `transform` config |
| Vitest | Yes | Handles .ts natively |

If adding a new test runner that fails to import from `packages/config`, add a transform config. Do not add a build step to `packages/config` -- it would break the simplicity that makes it useful.

## Stub Packages

Some packages are intentionally empty stubs. A stub package:
- Has a valid `package.json` and `README.md`
- Contains no source code (or minimal placeholder code)
- Exists to reserve the namespace and communicate intent
- Documents WHY it is empty and what should go there eventually

`packages/ui` is the canonical Blueprint stub example. It exists to communicate the token-sharing strategy (design tokens are shared via `packages/config`, but components are platform-specific). See ADR-0060.

When creating a stub package:
1. Write a `README.md` that clearly states it is intentional, not WIP
2. Reference the ADR that explains the decision
3. Document what would live here if the decision changes
4. Add it to `pnpm-workspace.yaml` so workspace tooling sees it

## Environment Variables

Each app owns its own `.env.local`:

- `apps/web/.env.local`: `NEXT_PUBLIC_*` variables
- `apps/mobile/.env.local`: `EXPO_PUBLIC_*` variables

Never place `.env.local` at root. Supabase env vars (service role, DB URL) go in `supabase/.env` if needed for migrations.
