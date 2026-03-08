# Environment Variables

## Required variables

| Variable | Where used | Note |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | All Supabase clients | Find in Supabase dashboard → Settings → API |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | All Supabase clients | The new name for `ANON_KEY` (same key, different name) |

## PUBLISHABLE_KEY vs ANON_KEY

Supabase renamed `ANON_KEY` to `PUBLISHABLE_KEY` in 2024. They are the same key. If you see tutorials using `NEXT_PUBLIC_SUPABASE_ANON_KEY`, use `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` instead — that's the current convention.

## NEXT_PUBLIC_ prefix rules

Variables starting with `NEXT_PUBLIC_` are visible in the browser. This is intentional for Supabase URL and publishable key — they are designed to be public.

Never add `NEXT_PUBLIC_` to secrets like:
- Service role key
- Stripe secret key
- Any API key labeled "secret"

## File setup

Copy `.env.local.example` to `.env.local` and fill in values. Never commit `.env.local` to git.

## Checking if env vars are set

The project includes `lib/utils.ts` with a `hasEnvVars` helper. Use it to show setup warnings in development:

```ts
import { hasEnvVars } from "@/lib/utils";

if (!hasEnvVars) {
  // Show setup instructions
}
```
