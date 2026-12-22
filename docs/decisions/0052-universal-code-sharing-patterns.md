---
ID: ADR-0052
TITLE: Universal Code Sharing Patterns
AI_CONTEXT: Load when implementing platform-specific logic, configuring Metro/Webpack resolution, or sharing design tokens between web and mobile
DEPENDENCIES:
  [
    "decisions/0050-react-native-adoption-expo.md",
    "decisions/0051-monorepo-turborepo-pnpm-workspaces.md",
  ]
TECH: [nextjs, expo, supabase, nativewind]
---

# ADR-0052: Universal Code Sharing Patterns

## Status

Superseded by 0137 (accepted 2026-04-01)

## Context

Some code differs between web and mobile even when the API is identical. The Supabase client uses `@supabase/ssr` with cookies on web but `@supabase/supabase-js` with `expo-secure-store` on mobile. PostHog uses `posthog-js` on web and `posthog-react-native` on mobile. File upload uses browser APIs on web and `expo-image-picker` on mobile. A consistent resolution pattern avoids platform checks scattered across business logic.

## Decision

### Platform resolution via package.json exports

Packages that contain platform-specific logic use the `exports` field in `package.json` with condition keys:

```json
{
  "exports": {
    ".": {
      "react-native": "./src/client.native.ts",
      "browser": "./src/client.web.ts",
      "default": "./src/client.web.ts"
    }
  }
}
```

Metro resolves the `react-native` condition. Webpack/Turbopack resolves `browser`. Consuming code imports `@pareto/db` without knowing which platform file runs underneath.

### File naming convention

Platform-specific logic files use `.web.ts` / `.native.ts` extensions in `packages/` and `lib/` directories. Components do NOT use this pattern (each app owns its own `components/ui/`).

### Design tokens

A single `packages/config/tailwind/tokens.ts` exports plain JS objects with OKLCH color values, spacing scale, and typography. Both platforms consume this file:

- **Web:** Tailwind CSS v4 imports tokens in `tailwind.config.ts`
- **Mobile:** NativeWind v4 imports the same tokens in its own `tailwind.config.ts`

This keeps the design language consistent without coupling the rendering layer.

### Shared hooks

Hooks in `packages/hooks/` import from `@pareto/db`. Platform resolution happens transparently at the `db` package level. The hook code itself is platform-agnostic.

## Consequences

- `AsyncStorage` and `expo-secure-store` are peer dependencies of `packages/db`, resolved by `apps/mobile`.
- Metro config requires `unstable_enablePackageExports = true` to support the `exports` field.
- Each app has a separate `tailwind.config.ts` that imports shared tokens from `@pareto/config`.
- Adding a new platform-specific concern (e.g., push notifications, biometrics) follows the same pattern: add `.web.ts` / `.native.ts` files in the relevant package, update `exports`.
- TypeScript path aliases must be configured per app (`tsconfig.json`) to resolve `@pareto/*` packages correctly.
