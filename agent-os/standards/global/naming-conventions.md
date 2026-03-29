# Naming Conventions

Use the native convention of each ecosystem.
Consistency > personal preference.

## By Context

| Context               | Convention                             | Example                                    |
| --------------------- | -------------------------------------- | ------------------------------------------ |
| URLs / routes         | `kebab-case`                           | `/user-profile`, `/purchase-success`       |
| URL query param keys  | `kebab-case`                           | `?return-url=`, `?sort-by=`, `?page-size=` |
| Files (components)    | `kebab-case.tsx`                       | `user-profile.tsx`, `search-bar.tsx`       |
| Files (hooks)         | `kebab-case.ts`                        | `use-cart.ts`, `use-auth.ts`               |
| Files (utils/lib)     | `kebab-case.ts`                        | `format-date.ts`, `file-store.ts`          |
| Directories           | `kebab-case`                           | `admin-panel/`, `auth-flows/`              |
| DB tables             | `plural snake_case`                    | `user_profiles`, `cart_items`              |
| DB columns            | `snake_case`                           | `created_at`, `deleted_by`                 |
| DB functions (RPC)    | `snake_case`                           | `get_catalog_resources`                    |
| RPC parameters        | `p_snake_case`                         | `p_user_id`, `p_page_size`                 |
| React components      | `PascalCase`                           | `UserProfile`, `SearchBar`                 |
| Variables / functions | `camelCase`                            | `getUser()`, `cartItems`                   |
| Constants             | `UPPER_SNAKE_CASE`                     | `MAX_FILE_SIZE`, `CACHE_TIERS`             |
| Types / interfaces    | `PascalCase`                           | `UserProfile`, `CartItem`                  |
| Enums                 | `PascalCase` name, `PascalCase` values | `UserRole.Admin`                           |
| Booleans              | `is/has/should` prefix                 | `isLoading`, `hasError`, `shouldRefetch`   |
| Event handlers        | `on` prefix                            | `onClick`, `onSubmit`, `onChange`          |
| Hooks                 | `use` prefix                           | `useCart`, `useAuth`                       |
| Migration files       | `YYYYMMDDHHMMSS_action_object.sql`     | `20260314232100_create_profiles.sql`       |

## File ↔ Export Match

```
user-profile.tsx  →  export function UserProfile()
use-cart.ts       →  export function useCart()
format-date.ts    →  export function formatDate()
```

## Documentation Files

- Standard docs: `kebab-case.md` (e.g., `setup-guide.md`)
- Platform-mandated: `UPPER_CASE.md` (e.g., `CLAUDE.md`, `README.md`)

See `naming-data-model` for detailed data model naming (IDs, booleans, timestamps, selects).

## Migration Files

- Format: `YYYYMMDDHHMMSS_{action}_{object}.sql` — 14-digit UTC timestamp, never truncated
- Generate with: `date -u +%Y%m%d%H%M%S` (UTC flag mandatory)
- BAD: `00000000000000_`, `20260314_` (date only), `2026031423_` (10 digits)
- See `naming-data-model` for column naming, `migration-safety` for risk classification
