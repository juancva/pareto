---
paths: ["packages/**/*.ts", "packages/**/*.tsx"]
---

# Monorepo Import Guard

When editing any file in `packages/**`, flag immediately if the file imports from these forbidden modules:

## Forbidden imports in packages/

| Import                             | Why forbidden                                                    |
| ---------------------------------- | ---------------------------------------------------------------- |
| `next`                             | Couples shared packages to the Next.js app                       |
| `next/headers`                     | Server-only Next.js API                                          |
| `next/navigation`                  | Next.js routing belongs in `apps/web`                            |
| `next-themes`                      | Theming belongs in `apps/web`                                    |
| `@supabase/ssr` (as direct import) | Cookie-bound client. Only allowed in `packages/db/src/client.ts` |
| `posthog-js`                       | Observability goes through `apps/web/lib/observability/`         |
| `posthog-node`                     | Server-only                                                      |
| `react-dom`                        | Rendering belongs in `apps/web`                                  |

## Forbidden browser globals in packages/

Also flag direct usage of these browser globals in `packages/**` files:

| Global           | Why forbidden                     |
| ---------------- | --------------------------------- |
| `window`         | Undefined during server rendering |
| `document`       | Undefined during server rendering |
| `localStorage`   | Undefined during server rendering |
| `sessionStorage` | Undefined during server rendering |

Exception: `typeof window !== 'undefined'` guard is acceptable for SSR checks.

## What to do

1. If editing a shared file in `packages/` and you need a Next.js or browser-only import: move that code to `apps/web/`, or pass the dependency in as an argument
2. If the import is for types only: use `import type` (type-only imports are safe)
3. Reference: `PROJECT_STANDARDS.md` (`monorepo-conventions`)

## Scope

- Applies to: `packages/**/*.ts`, `packages/**/*.tsx`
- Does NOT apply to: `apps/web/**`, test files
- One exception: `packages/hooks/src/live/server-page.ts` imports `next/navigation` to refresh the server parts of the page
