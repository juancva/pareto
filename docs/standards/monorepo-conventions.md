# Monorepo conventions

## Workspace

- Every `tsconfig.json` extends `packages/config/typescript/*`. `supabase/functions/deno.json` repeats the same strict options, because Deno does not read that base: change both.
- `patches/next@<version>.patch` stops a blank page after a failed prefetch. On an upgrade move it; drop it only when `live-refresh.spec.ts` passes without it on `next start`.

## What a package may import

- Packages are deep modules: read [packages/README.md](../../packages/README.md) before you add or import one.
- Never add `next`, `next-themes`, `react-dom`, `nuqs`, a Radix package or PostHog to the code of a package: they tie it to one app. Move that code to `apps/web` or receive the dependency as an argument. The one exception is `packages/hooks/lib/live/live-updates.ts`, which takes `useRouter` from `next/navigation` to refresh the server parts of a page.
- The app reads its environment variables and passes the values. The exceptions read only public ones: `packages/db/client.ts` and `packages/hooks/lib/live/server-page.ts`.

## Environment variables

- `apps/web/lib/env.ts` validates every variable at build. Read them from there, because a missing one in `process.env` fails only when the code runs. Only `next.config.ts` and the modules it imports, and the two package files named above, read `process.env` directly, besides what Next.js and Vercel set, such as `NODE_ENV`.
- A new variable goes in `env.ts` and `apps/web/.env.example`; if the server reads it during the build, also in `passThroughEnv` in `turbo.json`, or Turborepo hides it.
- `enable_confirmations = false` in `supabase/config.toml` is for local only; production turns it on ([fork guide](../fork-guide.md#production)).
- Never name `seed.sql` in `supabase/config.toml`: Supabase Branching would run it in every preview branch, and its passwords are public.
