# URL State Management

Manage shareable view state via URL search params. Covers library choice (nuqs), pagination, filters, search debounce, tab deep-linking, param key naming, and security constraints.

> **Principle:** If a user should be able to copy the URL and share it (same view for the recipient), that state belongs in the URL. Everything else belongs in component state, form state, or server cache.

## When to Use URL State

- Filters, pagination, search query, sort order
- Active tab (only when deep-linking is a stated product requirement)
- Any view state that should survive a page refresh or browser share

## When NOT to Use URL State

- Transient UI: modal open/close, hover, accordion, animation
- Form drafts (use sessionStorage or React Hook Form)
- Error messages, loading states, toast notifications
- Sensitive data: tokens, passwords, PII (NEVER in URL; see Security section)

## Decision Table

| State type           | Where                 | Example                          |
| -------------------- | --------------------- | -------------------------------- |
| Shareable view state | URL search params     | `?page=2&sort=name&q=shoes`      |
| Transient UI         | useState              | Modal open, hover, accordion     |
| Form input           | React Hook Form + Zod | Login form, checkout             |
| Server data          | React Query           | User profile, product list       |
| Complex client state | Zustand               | Shopping cart, multi-step wizard |

## Recommended Library: nuqs

For Next.js projects, use [nuqs](https://nuqs.47ng.com/) for type-safe URL state management.

### Core hooks

- `useQueryState` for single params
- `useQueryStates` for multiple atomic updates (batch several params in one URL change)

### Type-safe parsers

```ts
import { parseAsInteger, parseAsString, parseAsBoolean, parseAsArrayOf } from "nuqs";

// Single param
const [page, setPage] = useQueryState("page", parseAsInteger.withDefault(1));

// Multiple params (atomic update)
const [filters, setFilters] = useQueryStates({
  page: parseAsInteger.withDefault(1),
  sort: parseAsString.withDefault("newest"),
  q: parseAsString.withDefault(""),
});
```

### History behavior

- `history: 'replace'` for filters (back button skips filter changes; this is the default for most filter UIs)
- `history: 'push'` only when navigating back through filter history is an explicit UX requirement

### Server re-render

- `shallow: false` to trigger server re-render when param changes (needed when server components read searchParams)

### Debounce

- `debounce(300)` for search inputs (prevents URL thrashing while typing)

### Other stacks

- **Vite + React:** nuqs works with any React framework via adapters
- **Flutter:** Use `GoRouter` query parameters

## Pagination in URL

| Strategy | URL shape        | When to use                                                             |
| -------- | ---------------- | ----------------------------------------------------------------------- |
| Offset   | `?page=2`        | Bounded data with page-number UI (tables, admin panels, search results) |
| Cursor   | `?cursor=eyJ...` | Unbounded data, infinite scroll, feeds                                  |

Reference: `database/cursor-pagination` standard for cursor implementation details.

## Filter Serialization

| Type         | URL shape            | nuqs parser                     |
| ------------ | -------------------- | ------------------------------- |
| Single value | `?category=shoes`    | `parseAsString`                 |
| Multi-value  | `?tags=react,nextjs` | `parseAsArrayOf(parseAsString)` |
| Boolean      | `?in-stock=true`     | `parseAsBoolean`                |
| Integer      | `?page=2`            | `parseAsInteger`                |

## Search

- Debounce input (300ms) before updating URL
- Use `history: 'replace'` (do not pollute browser history with every keystroke)
- Use `shallow: false` (trigger server re-render for search results)

```ts
const [query, setQuery] = useQueryState('q', parseAsString
  .withDefault('')
  .withOptions({ history: 'replace', shallow: false })
);

// In the input component, debounce the setter
<Input onChange={(e) => debouncedSetQuery(e.target.value)} />
```

## Tab Deep-Linking

- **Default:** client state (`useState`). Tabs are a view switch, not a navigation event.
- Add `?tab=security` only when deep-linking is a stated product requirement.
- If using URL tabs, use `history: 'replace'` (tab switches should not create history entries).

Reference: `navigation-patterns` standard for tab URL routing decision table.

## URL Param Key Naming

Use **kebab-case** for all query parameter keys.

| Correct          | Incorrect       |
| ---------------- | --------------- |
| `?sort-by=name`  | `?sortBy=name`  |
| `?page-size=20`  | `?pageSize=20`  |
| `?in-stock=true` | `?inStock=true` |

Reference: `naming-conventions` standard for the full naming rules.

## Security

- **NEVER** put tokens, passwords, PII, session IDs, or API keys in URL params
- URLs are logged in server access logs, browser history, analytics tools, and referrer headers
- Redirect URLs passed as params (`?redirect=/dashboard`) must be validated server-side to prevent open redirect attacks

Reference: `redirect-security` standard for redirect URL validation patterns.

## nuqs vs useSearchParams

Use `nuqs` (`useQueryState`, `useQueryStates`) for **stateful filters and pagination** — params that persist across navigation and should be bookmarkable. Use Next.js `useSearchParams()` for **read-once ephemeral params** (auth callbacks, redirect targets, one-time tokens) where you read the value once on mount and never write back.

## Rules

- Use URL search params for any state the user should be able to share or bookmark
- Use nuqs (or equivalent type-safe library) instead of manual URLSearchParams manipulation
- Debounce search inputs (300ms) before updating URL params
- Default to `history: 'replace'` for filters and search; use `history: 'push'` only when back-through-filter-history is an explicit UX requirement
- Use `shallow: false` when server components need to re-render on param changes
- Use kebab-case for all URL param keys (`sort-by`, not `sortBy`)
- Never put sensitive data (tokens, PII, passwords) in URL params
- Validate redirect URLs in params server-side (see `redirect-security`)
- For pagination, use offset (`?page=2`) for bounded data and cursor (`?cursor=...`) for unbounded data
- Tab state defaults to `useState`; add `?tab=` only when deep-linking is a stated product requirement
- See also: `state-management` for the full state decision tree
- See also: `navigation-patterns` for tab URL routing decisions
- See also: `database/cursor-pagination` for cursor implementation
- See also: `naming-conventions` for kebab-case convention
