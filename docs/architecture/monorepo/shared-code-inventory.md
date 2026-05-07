---
TITLE: Shared Code Inventory
AI_CONTEXT: Reference during monorepo migration. Maps source files to target packages.
DEPENDENCIES: []
TECH: [domain]
---

# Shared Code Inventory

Files moving from root to `packages/` during monorepo migration.

## packages/types (@pareto/types)

| Source                    | Notes                                      |
| ------------------------- | ------------------------------------------ |
| `types/database.types.ts` | Supabase generated types, zero deps        |
| `lib/types/dto-tiers.ts`  | DTO tier types                             |
| `lib/auth/types.ts`       | UserProfile, JwtClaims, AppRole interfaces |
| `lib/logging/types.ts`    | Logging payload types                      |

## packages/validators (@pareto/validators)

| Source                         | Notes                                 |
| ------------------------------ | ------------------------------------- |
| `lib/auth/password-schemas.ts` | Zod v4 schemas. Import path: `zod/v4` |

## packages/utils (@pareto/utils)

| Source                  | Notes                                   |
| ----------------------- | --------------------------------------- |
| `lib/utils.ts`          | `cn()` function (clsx + tailwind-merge) |
| `lib/utils/initials.ts` | `getInitials()` string utility          |

## packages/db (@pareto/db)

| Source                   | Target             | Notes                                                       |
| ------------------------ | ------------------ | ----------------------------------------------------------- |
| `lib/supabase/client.ts` | `client.web.ts`    | createBrowserClient from @supabase/ssr                      |
| (new)                    | `client.native.ts` | createClient from @supabase/supabase-js + expo-secure-store |
| `lib/supabase/errors.ts` | `errors.ts`        | Error mapping utilities, portable                           |

## packages/hooks (@pareto/hooks)

| Source                     | Change needed                                           |
| -------------------------- | ------------------------------------------------------- |
| `lib/hooks/use-*.ts` (all) | Swap import: `@/lib/supabase/client` to `@pareto/db` |
| `lib/query-keys/*`         | Move as-is                                              |
| `lib/query-config.ts`      | Move as-is (CACHE_TIERS)                                |

## packages/config (@pareto/config)

| Target                  | Content                                                    |
| ----------------------- | ---------------------------------------------------------- |
| `typescript/base.json`  | Shared strict tsconfig                                     |
| `typescript/react.json` | Extends base, adds JSX                                     |
| `tailwind/tokens.ts`    | Design token SSoT: OKLCH values extracted from globals.css |
