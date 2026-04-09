# Platform Package Rules: Dependency Boundaries

Strict dependency rules for monorepo packages. Prevents platform-specific code from leaking into shared packages.

## Package Dependency Matrix

| Package               | Allowed deps                                                                     | NOT allowed            |
| --------------------- | -------------------------------------------------------------------------------- | ---------------------- |
| `packages/config`     | None (zero runtime deps)                                                         | Any runtime dependency |
| `packages/types`      | None (zero runtime deps)                                                         | Any runtime dependency |
| `packages/validators` | `zod` (import from `zod/v4`)                                                     | Platform-specific deps |
| `packages/utils`      | `clsx`, `tailwind-merge`                                                         | Platform-specific deps |
| `packages/db`         | `@supabase/supabase-js` (direct)                                                 | `next`, `react-native` |
| `packages/hooks`      | `@tanstack/react-query`, `@blueprint/db`, `@blueprint/types`, `@blueprint/utils` | `next`, `react-native` |

## Platform-Specific Deps via Peer Dependencies

`packages/db` needs platform-specific adapters, but declares them as `peerDependencies` (resolved by the consuming app):

```jsonc
// packages/db/package.json
{
  "dependencies": {
    "@supabase/supabase-js": "^2.x",
  },
  "peerDependencies": {
    "@supabase/ssr": "^0.x",
    "expo-secure-store": "*",
    "@react-native-async-storage/async-storage": "*",
  },
  "peerDependenciesMeta": {
    "@supabase/ssr": { "optional": true },
    "expo-secure-store": { "optional": true },
    "@react-native-async-storage/async-storage": { "optional": true },
  },
}
```

Web apps install `@supabase/ssr`. Mobile apps install `expo-secure-store` and `@react-native-async-storage/async-storage`. The package itself imports neither directly.

## Forbidden in Any Package

These dependencies must NEVER appear in `packages/*/package.json`:

- `next`, `next-themes`
- `@supabase/ssr` (as direct dep, peer is OK)
- `posthog-js`, `posthog-node`
- Any `expo-*` (as direct dep, peer is OK)
- `react-dom`, `react-native`
- `nuqs` (URL state is web-only)
- Any `@radix-ui/*` (UI is app-level)

## App-Level Allowlist

### apps/web only

`next`, `next-themes`, `@supabase/ssr`, `posthog-js`, `posthog-node`, `nuqs`, `@radix-ui/*`, `react-dom`

### apps/mobile only

`expo`, `expo-router`, `expo-secure-store`, `react-native`, `nativewind`, `react-native-reusables`

## Package Descriptions

- **packages/config:** TypeScript configs, ESLint configs, design token values. Zero runtime code.
- **packages/types:** Pure TypeScript interfaces and type definitions. Includes `database.types.ts` from Supabase codegen.
- **packages/validators:** Zod schemas shared across web and mobile. Import from `zod/v4` only.
- **packages/utils:** Platform-agnostic utilities. Only `clsx` and `tailwind-merge` as deps.
- **packages/db:** Supabase client factory with platform resolution (.web.ts / .native.ts). Direct dep on `@supabase/supabase-js`, peer deps for platform adapters.
- **packages/hooks:** TanStack Query hooks consuming `@blueprint/db`. No platform imports.

## peerDependenciesMeta: Avoiding Phantom Peer Warnings

When a package needs platform-specific adapters, declare them as optional peers. This prevents pnpm from warning web devs about a missing `expo-secure-store` and mobile devs about a missing `@supabase/ssr`.

```jsonc
// packages/db/package.json -- canonical example
{
  "peerDependencies": {
    "@supabase/supabase-js": ">=2.0.0",
    "@supabase/ssr": ">=0.1.0",
    "expo-secure-store": "*"
  },
  "peerDependenciesMeta": {
    "@supabase/supabase-js": { "optional": false }, // required by all consumers
    "@supabase/ssr": { "optional": true },          // web only
    "expo-secure-store": { "optional": true }       // mobile only
  }
}
```

Rules:
- `optional: false` = required by every consumer (still declare as peer so the app controls the version)
- `optional: true` = installed only by the platform that needs it
- Never install optional peers as `devDependencies` in the package itself -- that installs them globally and defeats the point

## New Package Checklist

1. Check if the functionality belongs in an existing package first.
2. Create with proper structure: `package.json` (scoped name, exports), `tsconfig.json` (extends config), `index.ts` (barrel).
3. Add to `turbo.json` pipeline if it has build/test tasks.
4. Add `"workspace:*"` reference in consuming packages.
5. Verify no forbidden deps before committing.
