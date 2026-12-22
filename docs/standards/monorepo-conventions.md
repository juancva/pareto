# Monorepo conventions

Stack: Turborepo + pnpm workspaces. ADR-0059. This file covers workspace layout, import guards, env management, and TypeScript wiring. Cross-links: the user skill `standards` -> `~/.agents/skills/standards/reference/code-quality.md` (TypeScript PRINCIPLE), [backend-layers.md](backend-layers.md) (RPC/EF/SA hierarchy).

---

## Workspace layout

```
root/
├── apps/
│   └── web/              # Next.js (App Router)
├── packages/
│   ├── config/           # TS configs, zero runtime deps
│   ├── types/            # Pure TS interfaces + database.types.ts (codegen)
│   ├── validators/       # Zod schemas
│   ├── utils/            # Platform-agnostic utilities (clsx, tailwind-merge only)
│   ├── db/               # Supabase client factory, error helpers
│   └── hooks/            # TanStack Query hooks
├── supabase/             # Migrations, seed, edge functions, repo root, NOT inside any app
├── pnpm-workspace.yaml
├── turbo.json
└── package.json          # devDependencies ONLY (turbo, typescript, eslint)
```

Key invariants:
- `supabase/` lives at repo root; never duplicate inside an app.
- Root `package.json` carries devDeps only; never app-level deps.
- Type generation target: `packages/types/database.types.ts` (single SSoT).

### Top-5 most-violated rules ⚠️

1. **Tests live with code.** `Feature.test.ts` colocated with source; `__tests__/` for multi-file integration.
2. **`.env.example` lives in `apps/{app}/`, not at repo root.** The web app uses `apps/web/.env.example`.
3. **Every `tsconfig.json` extends `@repo/config/typescript/*`.** No standalone tsconfig in any package or app.
4. **No empty directories.** Stub packages need `package.json` + `README.md` documenting WHY they are empty.
5. **Root directory clean.** No ghost `.next/`, stale `node_modules/`, or app-level lock files at root.

---

## @repo/* scope + workspace protocol

```jsonc
// packages/hooks/package.json
{
  "name": "@repo/hooks",
  "version": "0.0.0",
  "exports": { ".": "./index.ts" }
}
```

```jsonc
// apps/web/package.json, reference internal packages
{
  "dependencies": {
    "@repo/hooks": "workspace:*",
    "@repo/types": "workspace:*"
  }
}
```

❌ BAD: `"@repo/hooks": "file:../../packages/hooks"` or a pinned version number.
✅ GOOD: `"workspace:*"` always. Forks rename the scope from `@repo` to match their project.

---

## Turbo pipeline

```jsonc
// turbo.json
{
  "tasks": {
    "build": { "dependsOn": ["^build"], "outputs": [".next/**", "dist/**"] },
    "dev":   { "persistent": true, "cache": false },
    "lint":  {},
    "test":  {}
  }
}
```

- `build` depends on `^build`: upstream packages build before consumers. Always declare `outputs`.
- `lint` and `test` run in parallel with no dependency chain.

### Filtering, always run from root

❌ BAD: `cd apps/web && pnpm dev`
✅ GOOD: `pnpm --filter @repo/web dev`

❌ BAD: `cd packages/validators && pnpm test`
✅ GOOD: `pnpm --filter @repo/validators test`

Why: running inside a subdirectory bypasses Turbo's cache graph and breaks dependency ordering.

---

## Platform package rules (import guard)

Prevents app-specific code from leaking into shared packages.

| Package | Allowed deps | ❌ NEVER |
|---|---|---|
| `packages/config` | None (zero runtime) | Any runtime dep |
| `packages/types` | None (zero runtime) | Any runtime dep |
| `packages/validators` | `zod` (import from `zod/v4`) | App-specific |
| `packages/utils` | `clsx`, `tailwind-merge` | App-specific |
| `packages/db` | `@supabase/supabase-js`, `@supabase/ssr` (optional peer) | `next` |
| `packages/hooks` | `@tanstack/react-query`, `@repo/db`, `@repo/types`, `@repo/utils` | `next` |

**Forbidden in any `packages/*`:**
`next`, `next-themes`, `@supabase/ssr` (except in `packages/db`), `posthog-js`, `posthog-node`, `react-dom`, `nuqs`, any `@radix-ui/*`.

### Adapters via optional peers

`packages/db` needs the cookie-based auth adapter that the app installs. Declare it as an optional peer, not a direct dependency.

```jsonc
// packages/db/package.json
{
  "dependencies": { "@supabase/supabase-js": "^2.x" },
  "peerDependencies": {
    "@supabase/ssr": ">=0.1.0"
  },
  "peerDependenciesMeta": {
    "@supabase/ssr": { "optional": true }
  }
}
```

`apps/web` installs `@supabase/ssr`. Only `packages/db/src/client.web.ts` imports it.

❌ BAD: installing optional peers as `devDependencies` inside the package (installs them globally, defeats isolation).

### Edit-time enforcement

The path-scoped rule `.claude/rules/monorepo-import-guard.md` enforces the forbidden-dep matrix at edit time. This section is the explanation counterpart.

---

## Environment variables

### Per-app `.env.local`

Each app owns its own env file. Never place `.env.local` at repo root.

```
apps/web/.env.local     # NEXT_PUBLIC_* + server-only vars
```

### Prefix rules

| Variable | Prefix | Browser visible? |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `NEXT_PUBLIC_` | Yes, safe (public URL) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `NEXT_PUBLIC_` | Yes, limited by RLS |
| `SUPABASE_SERVICE_ROLE_KEY` | (none) | ❌ NEVER, bypasses all RLS |

Key: `PUBLISHABLE_KEY` is the canonical name (not `ANON_KEY`); AGENTS.md and `apps/web/lib/supabase/` are the SSoT. Update `.env.example` whenever a new var is added.

### Web: t3-env build-time validation

```ts
// apps/web/env.ts
import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

export const env = createEnv({
  server: {
    SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  },
  client: {
    NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  },
  runtimeEnv: {
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  },
});
```

❌ BAD: `process.env.NEXT_PUBLIC_SUPABASE_URL!` (crashes at runtime, not build).
✅ GOOD: `import { env } from "@/env"`, validated at build, fully typed.

### Dev vs prod config split

Committed config must be prod-safe by default. Dev convenience is opt-in.

✅ Pattern A (split files):
```toml
# supabase/config.toml, committed, prod-safe
[auth.email]
enable_confirmations = true

# supabase/config.local.toml, gitignored, dev overrides
[auth.email]
enable_confirmations = false
```

✅ Pattern B (env interpolation):
```toml
# supabase/config.toml, committed, prod-safe default
enable_confirmations = env(SUPABASE_AUTH_REQUIRE_EMAIL_CONFIRM, "true")
```

❌ BAD: `enable_confirmations = false` committed with comment "flip to true in prod", the comment is not a mechanism.

**Fork rule:** `.env.example` must contain prod-safe values only. Never copy `.env.local` values into it.

---

## TypeScript: tsconfig wiring (MECHANISM)

Every app and package `tsconfig.json` must extend a base from `packages/config`:

```jsonc
// apps/web/tsconfig.json
{
  "extends": "@repo/config/typescript/react.json",
  "compilerOptions": {
    "paths": { "@/*": ["./*"] }
  }
}

// packages/hooks/tsconfig.json
{
  "extends": "@repo/config/typescript/base.json"
}
```

Required strictness flags (must be on in the base):

```jsonc
{
  "compilerOptions": {
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitReturns": true,
    "noFallthroughCasesInSwitch": true,
    "forceConsistentCasingInFileNames": true
  }
}
```

`noUncheckedIndexedAccess` is the most impactful flag not in `strict: true`, array access returns `T | undefined`, preventing the classic `arr[0].field` crash on empty arrays.

The PRINCIPLE (why strict, `satisfies` vs `as`, `unknown` + narrowing) lives in the user skill `standards` (`~/.agents/skills/standards/reference/code-quality.md`).

### Path aliases

❌ BAD: `import { foo } from "../../../lib/utils"`
✅ GOOD: `import { foo } from "@/lib/utils"` within an app; `import { foo } from "@repo/utils"` cross-package.

`@/` resolves to the app root (`apps/web/`). Never use relative paths going up more than one level.

---

## New package checklist

1. Verify the functionality does not belong in an existing package.
2. Create: `package.json` (scoped `@repo/*` name, `exports`), `tsconfig.json` (extends config), `index.ts` (barrel).
3. Add to `turbo.json` pipeline if it has `build` or `test` tasks.
4. Add `"workspace:*"` reference in consuming packages.
5. Verify no forbidden deps before committing.

For stub packages: write a `README.md` stating it is intentional (not WIP), reference the ADR, document what would live there if the decision changes.
