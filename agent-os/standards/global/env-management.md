# Environment Variables: Validate at Build Time

If a required env var is missing, the app should crash at build — not fail silently at runtime.

## t3-env setup

```bash
pnpm add @t3-oss/env-nextjs zod
```

```ts
// src/env.ts
import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

export const env = createEnv({
  server: {
    NODE_ENV: z.enum(["development", "test", "production"]),
    SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
    // STRIPE_SECRET_KEY: z.string().startsWith('sk_'),
    // STRIPE_WEBHOOK_SECRET: z.string().startsWith('whsec_'),
  },
  client: {
    NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  },
  runtimeEnv: {
    NODE_ENV: process.env.NODE_ENV,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  },
});
```

## Usage

```ts
// BAD — no validation, crashes at runtime
const client = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
);

// GOOD — validated at build time, type-safe
import { env } from "@/env";

const client = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
```

## NEXT*PUBLIC* rules

| Variable                               | Prefix         | Browser visible?             |
| -------------------------------------- | -------------- | ---------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`             | `NEXT_PUBLIC_` | Yes — safe (public URL)      |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `NEXT_PUBLIC_` | Yes — safe (limited by RLS)  |
| `SUPABASE_SERVICE_ROLE_KEY`            | (none)         | **NEVER** — bypasses all RLS |
| `STRIPE_SECRET_KEY`                    | (none)         | **NEVER** — can charge cards |

## .env.example (always in repo)

```bash
# .env.example — copy to .env.local and fill in real values
DATABASE_URL=postgresql://...
NEXT_PUBLIC_SUPABASE_URL=https://xxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
```

## Secrets rotation

- Set new secret → deploy → verify → revoke old secret
- Store secrets in Vercel/platform env vars, NOT in `.env` files on servers
- If you accidentally commit a secret, rotate it immediately in the dashboard

## Observability env var

| Variable                            | Required?           | Purpose                                                                                                                                                                 |
| ----------------------------------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_OBSERVABILITY_ENABLED` | No (localhost only) | Set `true` to enable PostHog/Sentry capture in localhost for AI testing or QA. OFF by default to prevent false positives. See `integrations/observability-environment`. |

## Rules

- **t3-env + Zod** — validate all env vars at build time, import `env` object everywhere
- **`NEXT_PUBLIC_*`** = browser-visible (URLs, public keys only)
- **No prefix** = server-only (API keys, DB credentials, secrets)
- **Never commit** `.env`, `.env.local`, or any file with real secrets
- **`.env.example`** must be updated every time a new env var is added
- This is the complete SSoT for env var validation (build-time + runtime, web + mobile). The former `env-validation` standard was merged here.
- See also: `supabase/env-variables` for Supabase-specific env var naming (PUBLISHABLE_KEY vs ANON_KEY)

## Mobile Environment (Expo)

Expo uses the `EXPO_PUBLIC_` prefix (equivalent to `NEXT_PUBLIC_` for Next.js). Variables without this prefix are server-only and unavailable in the mobile bundle.

### Validation

`@t3-oss/env-nextjs` is Next.js-specific and cannot be used in Expo. Use plain Zod with `safeParse()` and a startup throw (better error message than `.parse()`):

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

### Per-app .env.local

In a monorepo, each app has its own `.env.local`:

```
apps/web/.env.local       NEXT_PUBLIC_SUPABASE_URL=...
apps/mobile/.env.local    EXPO_PUBLIC_SUPABASE_URL=...
```

Both point to the same Supabase project but use different prefixes. The `.env.example` in each app directory documents the required variables.
