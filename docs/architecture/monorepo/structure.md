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
apps/mobile/        -- Expo SDK 55 (src/ wrapper, NativeWind, expo-router)
packages/config/    -- TS configs (base, react, nextjs), design tokens (SSoT)
packages/types/     -- database.types.ts, auth types, DTO types
packages/validators/ -- Zod v4 schemas
packages/utils/     -- cn(), initials, format helpers (own vitest runner)
packages/db/        -- Supabase client (.web.ts/.native.ts platform resolution)
packages/hooks/     -- TanStack Query hooks (universal, own vitest runner)
packages/ui/        -- Loud-fail stub (ADR-0060: web=shadcn/ui, mobile=reusables)
supabase/           -- Migrations, seed, edge functions (shared, at root)
```

## ADR index

| ADR | Decision |
|---|---|
| 0050 | React Native adoption |
| 0051 | Monorepo (Turborepo + pnpm Workspaces) |
| 0052 | Universal code sharing strategy |
| 0059 | Structure lock contract (amended 2026-04-09) |
| 0060 | packages/ui loud-fail stub |

## Structure Contract (ADR-0059) — top 5 most-violated

1. Tests live with code: `packages/{pkg}/__tests__/` or `apps/{app}/tests/unit/`, never both.
2. `.env.example` in `apps/{app}/`, never root.
3. Every tsconfig MUST extend `@pareto/config/typescript/*`.
4. No empty dirs (delete, don't placeholder).
5. Root clean: only `apps/`, `packages/`, `supabase/`, `scripts/`, `docs/`, config. No ghost `.next/`, no legacy artifacts.

Full contract (all 11 items): `docs/decisions/0059-monorepo-structure-lock-contract.md`.

## Intentional patterns (do NOT "fix")

- `proxy.ts` in apps/web: intentional (Next.js 16, not middleware.ts)
- `src/` wrapper in apps/mobile: intentional (NativeWind + Metro monorepo)
- `packages/ui` loud-fail stub: intentional (ADR-0060)
- `.templateignore` covers all Pareto-internal files at root
- Dual test runner (Jest mobile + Vitest web): canonical

## Inventories

- `docs/architecture/monorepo/shared-code-inventory.md`
- `docs/architecture/monorepo/web-only-inventory.md`
- `docs/architecture/monorepo/mobile-audit-checklist.md`
- `docs/architecture/monorepo/migration-playbook.md`
