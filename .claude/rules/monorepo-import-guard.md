# Monorepo Import Guard

When editing any file in `packages/**`, flag immediately if the file imports from these forbidden modules:

## Forbidden imports in packages/

| Import                                                    | Why forbidden                                                                               |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `next`                                                    | Next.js is web-only; packages must be platform-agnostic                                     |
| `next/headers`                                            | Server-only Next.js API                                                                     |
| `next/navigation`                                         | Web routing, not portable                                                                   |
| `next-themes`                                             | CSS-based theming, web-only                                                                 |
| `@supabase/ssr` (as direct import)                        | Uses cookies; mobile uses AsyncStorage. Only allowed via platform resolution in packages/db |
| `posthog-js`                                              | Web PostHog SDK; mobile uses posthog-react-native                                           |
| `posthog-node`                                            | Server-only                                                                                 |
| `react-dom`                                               | Web renderer                                                                                |
| `react-native` (as direct import in non-.native.ts files) | Only allowed in .native.ts files                                                            |

## What to do

1. If editing a shared file in `packages/` and you need a platform-specific import: split into `.web.ts` / `.native.ts` pair
2. If the import is for types only: use `import type` (type-only imports are safe)
3. Reference: `agent-os/standards/global/platform-package-rules.md`

## Scope

- Applies to: `packages/**/*.ts`, `packages/**/*.tsx`
- Does NOT apply to: `apps/web/**`, `apps/mobile/**`, test files
