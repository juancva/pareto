# Monorepo conventions

Turborepo and pnpm workspaces: the app in `apps/web`, shared code in `packages/`, the backend in `supabase/`.

## Workspace

- The package scope is `@repo/*` and stays that way in every project: it carries no brand, so there is nothing to rename. Depend on a package with `"workspace:*"`.
- Every `tsconfig.json` extends `packages/config/typescript/*`. `supabase/functions/deno.json` repeats the same strict options, because Deno does not read that base: change both.
- `exactOptionalPropertyTypes` stays off: it only rejects an `undefined` that the code passes on purpose, also in `components/ui/`.
- The root `package.json` has only development tools.
- `patches/next@<version>.patch` stops a blank page: Next replaces what the server already sent with a link prefetch that is still pending, and shows nothing when that prefetch fails. An upgrade of `next` stops the install until the patch moves to the new version. Drop it only when `live-refresh.spec.ts` passes without it on `next start`.

## What a package may import

Dependencies point inward: the app uses the packages, never the reverse.

- Never add `next`, `next-themes`, `react-dom`, `nuqs`, a Radix package or PostHog to the code of a package: they tie it to one app. Move that code to `apps/web` or receive the dependency as an argument. The one exception is `packages/hooks/src/live/live-updates.ts`, which takes `useRouter` from `next/navigation` to refresh the server parts of a page.
- The app reads its environment variables and passes the values. The exceptions read only public ones: `packages/db/src/client.ts` and `packages/hooks/src/live/server-page.ts`.
- Use `window`, `document` or browser storage only behind `typeof window !== "undefined"`, because a package also runs on the server. No check catches this.
- A package shows only the files in its `exports`; the rest of `src/` is private, so it can change without a search for callers. Add a small entry for a separate use, as `@repo/db/errors`, instead of growing one `index.ts` that exports everything. Copy the shape of `packages/storage`.
- Tests of a package live in `__tests__/` and import its entries, so a change inside the package does not break them. Nothing else imports `__tests__/`.
- `pnpm depcruise:check` rejects a break of those two rules, a cycle, and a package that imports an app. It does not read `supabase/functions/` or `scripts/`.

## Environment variables

- `apps/web/lib/env.ts` validates every variable at build. Read them from there, because a missing one in `process.env` fails only when the code runs. Only `next.config.ts` and the modules it imports, and the two package files named above, read `process.env` directly, besides what Next.js and Vercel set, such as `NODE_ENV`. A constant of the `env` key of `next.config.ts` is also read as a literal `process.env.X`, because that lets the build drop the code that it turns off.
- A new variable goes in `env.ts` and in `apps/web/.env.example` in the same change, with a safe example value. If the server reads it during the build, it also goes in `passThroughEnv` of `build` in `turbo.json`, because Turborepo hides the rest. No task keeps a cache: tests and builds read files outside their package, and a forgotten one would replay an old green result.
- `NEXT_PUBLIC_` makes a value public. `SUPABASE_SERVICE_ROLE_KEY` skips row security: it never gets that prefix.
- `supabase/config.toml` configures the local stack. The values of production go in its `[remotes.production]` block ([fork guide](../fork-guide.md#production)). `enable_confirmations = false` is on purpose, so that a local sign-up enters at once; production turns it on. Never name `seed.sql` in this file: Supabase Branching runs what `[db.seed]` names in every preview branch, and the passwords of the seed are public.

## New package

1. Check that no existing package fits.
2. Create `package.json` (name `@repo/*`, `exports`), a `tsconfig.json` that extends the base, and `src/index.ts`.
