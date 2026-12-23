# Monorepo conventions

Stack: Turborepo + pnpm workspaces. This file covers workspace layout, import guards, env management, and TypeScript wiring. Cross-links: the user skill `standards` -> `~/.agents/skills/standards/reference/code-quality.md` (TypeScript PRINCIPLE), [backend-layers.md](backend-layers.md) (RPC/EF/SA hierarchy).

---

## Workspace layout

```
root/
├── apps/
│   └── web/              # Next.js (App Router)
├── packages/
│   ├── config/           # TS configs, zero runtime deps
│   ├── types/            # Pure TS interfaces + src/database.types.ts (codegen)
│   ├── validators/       # Zod schemas
│   ├── utils/            # Platform-agnostic utilities (clsx, tailwind-merge only)
│   ├── db/               # Supabase client factory, error helpers
│   ├── storage/          # Upload and avatar helpers
│   └── hooks/            # TanStack Query hooks
├── supabase/             # Migrations, seed, edge functions, repo root, NOT inside any app
├── pnpm-workspace.yaml
├── turbo.json
└── package.json          # devDependencies ONLY (turbo, typescript, eslint)
```

Key invariants:

- `supabase/` lives at repo root; never duplicate inside an app.
- Root `package.json` carries devDeps only; never app-level deps.
- Type generation target: `packages/types/src/database.types.ts`. `pnpm supabase:gen:types` also copies it to `supabase/functions/_shared/`.

### Most violated rules

1. **Tests have one home per workspace.** Web: `apps/web/tests/`. Packages: `__tests__/`. Edge Functions: next to the source. Detail: [testing-tooling.md](testing-tooling.md).
2. **`.env.example` lives in `apps/{app}/`, not at repo root.** The web app uses `apps/web/.env.example`.
3. **Every `tsconfig.json` extends `packages/config/typescript/*`.** No standalone tsconfig in any package or app.
4. **No empty directories.**
5. **Packages never read environment variables of one app.** The app reads them and passes the value.
6. **Root directory clean.** No ghost `.next/`, stale `node_modules/`, or app-level lock files at root.

---

## @repo/* scope + workspace protocol

```jsonc
// packages/hooks/package.json
{
  "name": "@repo/hooks",
  "version": "0.0.0",
  "exports": { ".": "./src/index.ts" },
}
```

```jsonc
// apps/web/package.json, reference internal packages
{
  "dependencies": {
    "@repo/hooks": "workspace:*",
    "@repo/types": "workspace:*",
  },
}
```

❌ BAD: `"@repo/hooks": "file:../../packages/hooks"` or a pinned version number.
✅ GOOD: `"workspace:*"` always. Forks keep the `@repo` scope; it is neutral on purpose (ADR-0137).

---

## Turbo pipeline

```jsonc
// turbo.json
{
  "tasks": {
    "build": { "dependsOn": ["^build"], "outputs": [".next/**", "dist/**"] },
    "dev": { "persistent": true, "cache": false },
    "typecheck": { "dependsOn": ["^typecheck"] },
    "test": { "outputs": [] },
  },
}
```

- `build` depends on `^build`: upstream packages build before consumers. Always declare `outputs`.
- `test` has no dependency chain. `pnpm lint` is not a Turbo task: one ESLint run covers the whole repo.

### Filtering, always run from root

❌ BAD: `cd apps/web && pnpm dev`
✅ GOOD: `pnpm --filter @repo/web dev`

❌ BAD: `cd packages/validators && pnpm test`
✅ GOOD: `pnpm --filter @repo/validators test`

Why: running inside a subdirectory bypasses Turbo's cache graph and breaks dependency ordering.

---

## Platform package rules (import guard)

Prevents app-specific code from leaking into shared packages.

| Package               | Allowed deps                                                    | ❌ NEVER        |
| --------------------- | --------------------------------------------------------------- | --------------- |
| `packages/config`     | None (zero runtime)                                             | Any runtime dep |
| `packages/types`      | None (zero runtime)                                             | Any runtime dep |
| `packages/validators` | `zod` (import from `zod/v4`), `@repo/types`                     | App-specific    |
| `packages/utils`      | `clsx`, `tailwind-merge`                                        | App-specific    |
| `packages/db`         | `zod`, `@supabase/supabase-js`, `@supabase/ssr` (optional peer) | `next`          |
| `packages/storage`    | `zod`, `@repo/db`                                               | `next`          |
| `packages/hooks`      | `zod`, `@tanstack/react-query`, `@repo/db`, `@repo/types`       | `next`          |

**Forbidden in any `packages/*`:**
`next`, `next-themes`, `@supabase/ssr` (except in `packages/db`), `posthog-js`, `posthog-node`, `react-dom`, `nuqs`, any `@radix-ui/*`.

### Adapters via optional peers

`packages/db` needs the cookie-based auth adapter that the app installs. Declare it as an optional peer, not a direct dependency.

```jsonc
// packages/db/package.json
{
  "dependencies": { "@supabase/supabase-js": "^2.x" },
  "peerDependencies": {
    "@supabase/ssr": ">=0.1.0",
  },
  "peerDependenciesMeta": {
    "@supabase/ssr": { "optional": true },
  },
}
```

`apps/web` installs `@supabase/ssr`. Only `packages/db/src/client.ts` imports it.

❌ BAD: installing optional peers as `devDependencies` inside the package (installs them globally, defeats isolation).

### Edit-time enforcement

The path-scoped rule `.claude/rules/monorepo-import-guard.md` enforces the forbidden-dep matrix at edit time. This section is the explanation counterpart.

**Entry points only.** Import a package through the entries in its `exports` (`@repo/db`, `@repo/db/errors`), never through a folder inside its `src/`. The dependency-cruiser rules `package-internals-from-app` and `package-internals-across-packages` reject it.

---

## Environment variables

### Per-app `.env.local`

Each app owns its own env file. Never place `.env.local` at repo root.

```
apps/web/.env.local     # NEXT_PUBLIC_* + server-only vars
```

### Prefix rules

| Variable                               | Prefix         | Browser visible?           |
| -------------------------------------- | -------------- | -------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`             | `NEXT_PUBLIC_` | Yes, safe (public URL)     |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `NEXT_PUBLIC_` | Yes, limited by RLS        |
| `SUPABASE_SERVICE_ROLE_KEY`            | (none)         | ❌ NEVER, bypasses all RLS |

Key: `PUBLISHABLE_KEY` is the canonical name (not `ANON_KEY`); AGENTS.md and `apps/web/lib/supabase/` are the SSoT. Update `.env.example` whenever a new var is added.

### Web: t3-env build-time validation

`apps/web/lib/env.ts` validates every variable with `createEnv`. Add a new variable there and to `.env.example` in the same change. A server variable that the build reads also goes in `build` in `turbo.json`, because Turborepo hides the rest: in `env` if its value changes what the build produces, in `passThroughEnv` if the build only checks that it is there.

❌ BAD: `process.env.NEXT_PUBLIC_SUPABASE_URL!` (crashes at runtime, not build).
✅ GOOD: `import { env } from "@/lib/env"`, validated at build, fully typed.

### Dev vs prod config split

`supabase/config.toml` configures the **local** stack. Production auth settings live in the Supabase dashboard; `docs/fork-guide.md` lists the ones to set there. `enable_confirmations = false` is committed on purpose: signup without friction is the template default (ADR-0112), not a dev shortcut. The production block in that guide turns confirmation on.

**Fork rule:** `.env.example` must contain prod-safe values only. Never copy `.env.local` values into it.

---

## TypeScript: tsconfig wiring (MECHANISM)

Every app and package `tsconfig.json` must extend a base from `packages/config`:

```jsonc
// apps/web/tsconfig.json
{
  "extends": "@repo/config/typescript/nextjs",
  "compilerOptions": {
    "paths": { "@/*": ["./*"] }
  }
}

// packages/hooks/tsconfig.json
{
  "extends": "../config/typescript/react.json"
}
```

The base also sets `noUncheckedIndexedAccess`, `noImplicitOverride` and `noFallthroughCasesInSwitch`, and every package typechecks its own tests. `supabase/functions/deno.json` repeats the same options, because Deno does not read the base. `exactOptionalPropertyTypes` stays off: it only rejects an `undefined` that the code passes on purpose, also in `components/ui/`, which nobody edits.

The PRINCIPLE (why strict, `satisfies` vs `as`, `unknown` + narrowing) lives in the user skill `standards` (`~/.agents/skills/standards/reference/code-quality.md`).

### Path aliases

❌ BAD: `import { foo } from "../../../lib/utils"`
✅ GOOD: `import { foo } from "@/lib/utils"` within an app; `import { foo } from "@repo/utils"` cross-package.

`@/` resolves to the app root (`apps/web/`). Never use relative paths going up more than one level.

---

## New package checklist

1. Verify the functionality does not belong in an existing package.
2. Create: `package.json` (scoped `@repo/*` name, `exports`), `tsconfig.json` (extends config), `src/index.ts` (barrel).
3. Add a path to `tsconfig.depcruise.json`, or the import rules do not see the package.
4. Add `"workspace:*"` reference in consuming packages.
5. Verify no forbidden deps before committing.
