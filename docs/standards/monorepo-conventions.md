# Monorepo conventions

Turborepo and pnpm workspaces: the app in `apps/web`, shared code in `packages/`, the backend in `supabase/`.

## Workspace

- The package scope is `@repo/*` and stays that way in every project: it carries no brand, so there is nothing to rename. Depend on a package with `"workspace:*"`.
- Every `tsconfig.json` extends `packages/config/typescript/*`. `supabase/functions/deno.json` repeats the same strict options, because Deno does not read that base: change both.
- `exactOptionalPropertyTypes` stays off: it only rejects an `undefined` that the code passes on purpose, also in `components/ui/`, which nobody edits.
- The root `package.json` has only development tools.
- `pnpm supabase:gen:types` writes `packages/types/src/database.types.ts`, its copy in `supabase/functions/_shared/` and the read map, `packages/hooks/src/reads/read-map.generated.ts`. Do not edit them.

## What a package may import

Dependencies point inward: the app uses the packages, never the reverse.

| Package               | May depend on                                                      |
| --------------------- | ------------------------------------------------------------------ |
| `packages/config`     | Nothing                                                            |
| `packages/types`      | Nothing                                                            |
| `packages/validators` | `zod` (import it from `zod/v4`), `@repo/types`                     |
| `packages/utils`      | `clsx`, `tailwind-merge`                                           |
| `packages/db`         | `zod`, `@repo/types`, `@supabase/supabase-js`, `@supabase/ssr`     |
| `packages/storage`    | `zod`, `@repo/db`, `browser-image-compression`                     |
| `packages/hooks`      | `zod`, `react`, `@tanstack/react-query`, `@repo/db`, `@repo/types` |

- Never add `next`, `next-themes`, `react-dom`, `nuqs`, a Radix package or PostHog to the code of a package: they tie it to one app. Move that code to `apps/web` or receive the dependency as an argument. The one exception is `packages/hooks/src/live/server-page.ts`, which takes `useRouter` from `next/navigation` to refresh the server parts of a page.
- The app reads its environment variables and passes the values. The exceptions read only public ones: `packages/db/src/client.ts` and `packages/hooks/src/live/server-page.ts`.
- Use `window`, `document` or browser storage only behind `typeof window !== "undefined"`, because a package also runs on the server. No check catches this.
- `@supabase/ssr` is an optional peer of `packages/db`, because the app installs it.
- `pnpm depcruise:check` rejects a cycle, a package that imports an app, and an import into the `src/` folders of another package. Use the entries in its `exports`.

## Environment variables

- `apps/web/lib/env.ts` validates every variable at build. Read them from there, never from `process.env`, which fails only when the code runs.
- A new variable goes in `env.ts` and in `apps/web/.env.example` in the same change, with a safe example value. If the server reads it during the build, it also goes in `passThroughEnv` of `build` in `turbo.json`, because Turborepo hides the rest. No task keeps a cache: tests and builds read files outside their package, and a forgotten one would replay an old green result.
- `NEXT_PUBLIC_` makes a value public. `SUPABASE_SERVICE_ROLE_KEY` skips row security: it never gets that prefix.
- `supabase/config.toml` configures the local stack. The values of production go in its `[remotes.production]` block ([fork guide](../fork-guide.md#production)). `enable_confirmations = false` is on purpose, so that a local sign-up enters at once; production turns it on.

## New package

1. Check that no existing package fits.
2. Create `package.json` (name `@repo/*`, `exports`), a `tsconfig.json` that extends the base, and `src/index.ts`.
3. Add its path to `tsconfig.depcruise.json`, or the import rules do not see it.
