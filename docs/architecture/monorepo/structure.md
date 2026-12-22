---
TITLE: Monorepo Structure (Pareto)
AI_CONTEXT: Load when proposing folder structure changes, adding new apps/packages, or verifying the structure lock contract (ADR-0059). Canonical layout reference.
DEPENDENCIES:
  - ./shared-code-inventory.md
  - ../../decisions/0059-monorepo-structure-lock-contract.md
  - ../../decisions/0051-monorepo-turborepo-pnpm-workspaces.md
TECH: [domain, nextjs]
STATUS: active
---

# Monorepo Structure (Pareto)

Audited canonical layout. See ADR-0059 (structure lock contract) before proposing changes.

## Directory layout

```
apps/web/           -- Next.js 16 (App Router, proxy.ts session)
packages/config/    -- TS configs (base, react, nextjs)
packages/types/     -- database.types.ts, auth types, DTO types
packages/validators/ -- Zod v4 schemas
packages/utils/     -- cn(), initials, format helpers (own vitest runner)
packages/db/        -- Supabase client, error helpers
packages/hooks/     -- TanStack Query hooks (universal, own vitest runner)
supabase/           -- Migrations, seed, edge functions (shared, at root)
```

## ADR index

| ADR | Decision |
|---|---|
| 0051 | Monorepo (Turborepo + pnpm Workspaces) |
| 0059 | Structure lock contract (amended 2026-04-09) |
| 0137 | Web-only template |

## Structure Contract (ADR-0059) — top 5 most-violated

1. Tests live with code: `packages/{pkg}/__tests__/` or `apps/{app}/tests/unit/`, never both.
2. `.env.example` in `apps/{app}/`, never root.
3. Every tsconfig MUST extend `@repo/config/typescript/*`.
4. No empty dirs (delete, don't placeholder).
5. Root clean: only `apps/`, `packages/`, `supabase/`, `scripts/`, `docs/`, config. No ghost `.next/`, no legacy artifacts.

Full contract (all 11 items): `docs/decisions/0059-monorepo-structure-lock-contract.md`.

## Intentional patterns (do NOT "fix")

- `proxy.ts` in apps/web: intentional (Next.js 16, not middleware.ts)
- `.templateignore` covers all Pareto-internal files at root

## Inventories

- `docs/architecture/monorepo/shared-code-inventory.md`
