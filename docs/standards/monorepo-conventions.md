# Monorepo conventions

Stack: Turborepo + pnpm workspaces. This file covers the rules that the workspace files do not show. Cross-links: the user skill `standards` -> `~/.agents/skills/standards/reference/code-quality.md` (TypeScript PRINCIPLE), [backend-layers.md](backend-layers.md) (RPC/EF/SA hierarchy).

---

## Workspace layout

- `supabase/` lives at repo root; never duplicate inside an app.
- Root `package.json` carries devDeps only; never app-level deps.
- Type generation target: `packages/types/src/database.types.ts`. `pnpm supabase:gen:types` also copies it to `supabase/functions/_shared/` and generates the read map, `packages/hooks/src/reads/read-map.generated.ts`.

### Most violated rules

1. **Tests have one home per workspace.** Web: `apps/web/tests/`. Packages: `__tests__/`. Edge Functions: next to the source. Detail: [testing-tooling.md](testing-tooling.md).
2. **`.env.example` lives in `apps/{app}/`, not at repo root.** The web app uses `apps/web/.env.example`.
3. **Every `tsconfig.json` extends `packages/config/typescript/*`.** No standalone tsconfig in any package or app.
4. **No empty directories.**
5. **Packages never read environment variables of one app.** The app reads them and passes the value.
6. **Root directory clean.** No ghost `.next/`, stale `node_modules/`, or app-level lock files at root.

---

## @repo/* scope + workspace protocol

❌ BAD: `"@repo/hooks": "file:../../packages/hooks"` or a pinned version number.
✅ GOOD: `"workspace:*"` always. Forks keep the `@repo` scope; it is neutral on purpose (ADR-0137).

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
| `packages/hooks`      | `zod`, `@tanstack/react-query`, `@repo/db`, `@repo/types`       | `next` (*)      |

(*) One file may import it: `packages/hooks/src/live/server-page.ts` takes `useRouter` from `next/navigation` to refresh the server parts of the page. So `next` is a peer of `@repo/hooks`.

**Forbidden in any other `packages/*` file:**
`next`, `next-themes`, `@supabase/ssr` (except in `packages/db`), `posthog-js`, `posthog-node`, `react-dom`, `nuqs`, any `@radix-ui/*`.

`packages/db` declares `@supabase/ssr` as an optional peer, because the app installs it. Do not install an optional peer as a `devDependency` of the package: it defeats the isolation.

**Entry points only.** Import a package through the entries in its `exports` (`@repo/db`, `@repo/db/errors`), never through a folder inside its `src/`. The dependency-cruiser rules `package-internals-from-app` and `package-internals-across-packages` reject it.

---

## Environment variables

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

`supabase/config.toml` configures the **local** stack. Each fork declares its production auth settings there, in the `[remotes.production]` block ([fork-guide.md](../fork-guide.md#production)), and compares them with the hosted project before the first deploy ([security checklist](../operations-sop/pre-fork-security-checklist.md), row 5). `enable_confirmations = false` is committed on purpose: signup without friction is the template default (ADR-0112), not a dev shortcut. The production block in that guide turns confirmation on, and sign-up then asks for a code (ADR-0145).

**Fork rule:** `.env.example` must contain prod-safe values only. Never copy `.env.local` values into it.

---

## TypeScript: tsconfig wiring (MECHANISM)

The base in `packages/config` sets `noUncheckedIndexedAccess`, `noImplicitOverride` and `noFallthroughCasesInSwitch`, and every package typechecks its own tests. `supabase/functions/deno.json` repeats the same options, because Deno does not read the base. `exactOptionalPropertyTypes` stays off: it only rejects an `undefined` that the code passes on purpose, also in `components/ui/`, which nobody edits.

The PRINCIPLE (why strict, `satisfies` vs `as`, `unknown` + narrowing) lives in the user skill `standards` (`~/.agents/skills/standards/reference/code-quality.md`).

---

## New package checklist

1. Verify the functionality does not belong in an existing package.
2. Create: `package.json` (scoped `@repo/*` name, `exports`), `tsconfig.json` (extends config), `src/index.ts` (barrel).
3. Add a path to `tsconfig.depcruise.json`, or the import rules do not see the package.
4. Add `"workspace:*"` reference in consuming packages.
5. Verify no forbidden deps before committing.
