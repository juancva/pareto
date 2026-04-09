# Environment Variables

## Required variables

| Variable                               | Where used           | Note                                                   |
| -------------------------------------- | -------------------- | ------------------------------------------------------ |
| `NEXT_PUBLIC_SUPABASE_URL`             | All Supabase clients | Find in Supabase dashboard → Settings → API            |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | All Supabase clients | The new name for `ANON_KEY` (same key, different name) |

## PUBLISHABLE_KEY vs ANON_KEY

Supabase renamed `ANON_KEY` to `PUBLISHABLE_KEY` in 2024. They are the same key. If you see tutorials using `NEXT_PUBLIC_SUPABASE_ANON_KEY`, use `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` instead — that's the current convention.

## NEXT*PUBLIC* prefix rules

Variables starting with `NEXT_PUBLIC_` are visible in the browser. This is intentional for Supabase URL and publishable key — they are designed to be public.

Never add `NEXT_PUBLIC_` to secrets like:

- Service role key
- Stripe secret key
- Any API key labeled "secret"

## File setup (Blueprint monorepo)

- **Web (`apps/web`):** copy repo root `.env.local.example` to **`apps/web/.env.local`** and fill in values. Next.js resolves env files from the app directory.
- **Mobile (`apps/mobile`):** copy **`apps/mobile/.env.example`** to **`apps/mobile/.env.local`**. Use `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (same values as web; Supabase’s Expo snippet may call the key `EXPO_PUBLIC_SUPABASE_KEY`).
- **Reference:** root **`.env.example`** documents every variable (optional integrations, Edge Functions, and so on).

Never commit `.env.local` files to git.

## Env validation at startup

Web: `apps/web/lib/env.ts` with `@t3-oss/env-nextjs` + Zod. Mobile: `apps/mobile/src/lib/env.ts` with Zod. Required vars are validated at startup; the app fails fast if they are missing.
