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

## Environment Variables

Each app owns its own `.env.local`:

- `apps/web/.env.local`: `NEXT_PUBLIC_*` variables
- `apps/mobile/.env.local`: `EXPO_PUBLIC_*` variables

Never place `.env.local` at root. Supabase env vars (service role, DB URL) go in `supabase/.env` if needed for migrations.
