# Environment Variable Validation

Validate all env vars at app startup with Zod. Fails fast if a required variable is missing — you find out locally, not in production at 3am.

## Setup

```ts
// lib/env.ts
import { z } from 'zod'

const envSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  // Add as you grow:
  // NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: z.string().startsWith('pk_'),
  // NEXT_PUBLIC_POSTHOG_KEY: z.string().min(1),
})

// Validate at import time — app crashes immediately if missing
export const env = envSchema.parse({
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
})
```

## Usage — replace all process.env references

```ts
// BAD — no validation, undefined at runtime
const client = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
)

// GOOD — validated at startup, type-safe
import { env } from '@/lib/env'

const client = createClient(
  env.NEXT_PUBLIC_SUPABASE_URL,
  env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
)
```

## Why this matters

- **Fails fast** if a required var is missing — not a silent runtime crash
- **Type safety** — `env.NEXT_PUBLIC_SUPABASE_URL` is `string`, not `string | undefined`
- **Single source of truth** — all env vars documented in one file

## Security rules for env vars

| Variable | Prefix | Can browser see it? |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `NEXT_PUBLIC_` | Yes — safe (public URL) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `NEXT_PUBLIC_` | Yes — safe (limited by RLS) |
| `SUPABASE_SERVICE_ROLE_KEY` | (none) | **NEVER** — bypasses all RLS |
| `STRIPE_SECRET_KEY` | (none) | **NEVER** — can charge cards |

- Next.js only exposes vars with `NEXT_PUBLIC_` prefix to the browser bundle
- Vars without `NEXT_PUBLIC_` prefix are only available server-side (Server Components, Route Handlers, Server Actions)
- If you accidentally commit a secret key, rotate it immediately in the dashboard

## Rules

- **Validate at startup** — Zod schema in `lib/env.ts`
- **Never use `process.env` directly** — always go through validated `env` object
- **`NEXT_PUBLIC_` prefix = browser-visible** — only for intentionally public values
- See also: `env-management` for naming conventions and `.env` file organization
- See also: `supabase/env-variables` for Supabase-specific variable names

## Mobile (Expo)

Expo only exposes vars with the `EXPO_PUBLIC_*` prefix to the client bundle. Do NOT use `t3-env` -- it is Next.js-only and fails in Metro.

Use plain Zod with `safeParse()` and a startup throw:

```ts
// apps/mobile/src/lib/env.ts
import { z } from "zod";

const envSchema = z.object({
  EXPO_PUBLIC_SUPABASE_URL: z.string().url(),
  EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
});

function getEnv() {
  const parsed = envSchema.safeParse({
    EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
    EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });

  if (!parsed.success) {
    console.error("Missing env vars:", parsed.error.flatten().fieldErrors);
    throw new Error("Invalid environment variables. Check .env.local");
  }

  return parsed.data;
}

export const env = getEnv();
```

Import as a side-effect in the root layout to trigger validation at startup:

```ts
// apps/mobile/src/app/_layout.tsx
import "@/lib/env"; // fail-fast validation at startup
```

| Rule | Web (Next.js) | Mobile (Expo) |
|------|--------------|---------------|
| Validation library | `t3-env` or plain Zod | Plain Zod only (`t3-env` is Next.js-only) |
| Public prefix | `NEXT_PUBLIC_` | `EXPO_PUBLIC_` |
| Parse method | `.parse()` (throws) | `.safeParse()` + manual throw (better error message) |
| Startup trigger | `lib/env.ts` imported by layout | Side-effect import `import "@/lib/env"` in root layout |
