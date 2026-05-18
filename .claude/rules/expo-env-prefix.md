---
paths: ["apps/mobile/**/*.ts", "apps/mobile/**/*.tsx"]
---

# Expo Env Prefix

When editing files in `apps/mobile/**`, environment variables must use `EXPO_PUBLIC_*` prefix.

## Check

Flag if any of these appear in `apps/mobile/**`:

- `process.env.NEXT_PUBLIC_*` (wrong prefix for Expo)
- `import.meta.env.*` (Vite syntax, not Expo)

Correct prefix: `process.env.EXPO_PUBLIC_*`

## Mapping

| Web (apps/web)                         | Mobile (apps/mobile)                   |
| -------------------------------------- | -------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`             | `EXPO_PUBLIC_SUPABASE_URL`             |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` |
| `NEXT_PUBLIC_POSTHOG_KEY`              | `EXPO_PUBLIC_POSTHOG_KEY`              |
| `NEXT_PUBLIC_POSTHOG_HOST`             | `EXPO_PUBLIC_POSTHOG_HOST`             |

## Why

Expo only exposes env vars prefixed with `EXPO_PUBLIC_` to the client bundle. Using `NEXT_PUBLIC_` will result in `undefined` at runtime.

## Scope

- Applies to: `apps/mobile/**/*.ts`, `apps/mobile/**/*.tsx`
- Does NOT apply to: `apps/web/**`, `packages/**`
