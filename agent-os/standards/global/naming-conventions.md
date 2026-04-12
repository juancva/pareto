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

## UI copy (admin screens)

**Capitalization** is owned by **`frontend/ui-text-capitalization`**. Blueprint default is **sentence case** for nav, `h1`, `metadata.title`, and buttons (e.g. **Audit logs**, **App settings**), not Title Case.

**Default for list/table screens:** align **nav**, **page `<h1>`** (`PageShell` `title`), **`metadata.title`**, and **`kebab-case` route segments** with the underlying collection when it reads naturally (e.g. `audit_logs` → **`/admin/audit-logs`** + title **Audit logs**; users → **`/admin/users`** + title **Users**). Prefer **plural segments** for plural table names so URLs match the mental model.

**Do not force plural** when it reads wrong or the screen is not “a list of entities”:

| Situation                                                   | Prefer                  | Example                                               |
| ----------------------------------------------------------- | ----------------------- | ----------------------------------------------------- |
| Section is a **workflow or capability**, not a row type     | Natural phrase          | **User management** (not “Users management”)          |
| **Uncountable / settings-style** area                       | Established label       | **App settings**, **Billing** (avoid awkward plurals) |
| **Single object or dashboard** (no data grid of one entity) | Singular or domain term | **Account**, **Overview**, **Dashboard**              |
| **Single-record** sheet or modal                            | Singular / “… entry”    | **Audit log entry**                                   |
| **Fixed English idiom** or product name                     | What sounds native      | Prefer clarity over mechanical plural                 |

Rule of thumb: **plural when the h1 answers “which _things_ am I looking at?”**; otherwise use the phrase users expect in English.

## Canonical pathname constants (SSoT)

Duplicating the same `/admin/...` or `/portal/...` string in sidebar, `next.config` redirects, `router.push`, and tests causes missed updates when the path changes.

- **BAD:** `"/admin/audit-logs"` copy-pasted in three files with no shared module.
- **GOOD:** `import { ADMIN_ROUTES, PORTAL_ROUTES } from "@/lib/routes"` (or `./lib/routes` from `next.config.ts`) — use `ADMIN_ROUTES.auditLogs`, `PORTAL_ROUTES.dashboard`, etc.

- **`lib/routes.ts`** exports **`ADMIN_ROUTES`**, **`PORTAL_ROUTES`**, and **`ADMIN_BREADCRUMB_SEGMENTS`** (last segment per admin path for breadcrumb label maps).
- **Legacy redirect sources** use **`ADMIN_ROUTES.auditLogLegacy`** next to **`ADMIN_ROUTES.auditLogs`** so renames stay coordinated.
- **`DEFAULT_AUTHENTICATED_ROUTE`** in `lib/auth/redirect.ts` is wired to **`PORTAL_ROUTES.dashboard`** (do not diverge).
- **Filesystem** `app/(app)/admin/...` folders must still match these paths; changing a route updates both `lib/routes.ts` and the `app/` tree in the same change.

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

## Rules

- Follow the **By Context** table for file, DB, and identifier naming.
- **Admin/portal path strings** that appear in more than one place → **`lib/routes.ts`** (not string literals).
- See also: `naming-data-model`, `nextjs-app-router-conventions`, `frontend/admin-ui-patterns`
