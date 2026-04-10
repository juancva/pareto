---
ID: ADR-0063
TITLE: Monorepo Structure Audit and Cleanup
AI_CONTEXT: Load when auditing monorepo structure, diagnosing ghost artifacts, or resolving test duplication across workspaces.
DEPENDENCIES:
  - ./0059-monorepo-structure-lock-contract.md
  - ./0060-packages-ui-stub-vs-real.md
  - ./0051-monorepo-turborepo-pnpm-workspaces.md
---

# 0063. Monorepo Structure Audit and Cleanup

**Date:** 2026-04-09
**Status:** accepted
**Supersedes:** partially amends 0059 (adds enforcement rules)

## Context and Problem Statement

After completing the Turborepo monorepo migration (ADR-0051) and mobile integration (Wave 3), a structural audit found 33 issues: ghost build artifacts at root, duplicated tests across workspaces, invalid pnpm config, empty migration dirs, and missing test runners for shared packages. A senior dev cloning the repo would immediately spot these as migration leftovers.

Blueprint is a forkable template: slop propagates to every project forked from it.

## Decision Outcome

Execute a 5-phase cleanup (Phase 6 is this documentation) with the following rules now codified:

### Rules Added to ADR-0059 Structure Contract

1. **Tests SSoT:** Tests for code in `packages/{pkg}/` live in `packages/{pkg}/__tests__/`. Tests for code in `apps/{app}/` live in `apps/{app}/tests/unit/`. Never both.
2. **No ghost artifacts:** Build artifacts (`.next/`, `dist/`) must never exist at monorepo root. Root `.gitignore` covers `apps/mobile/dist/`.
3. **No empty dirs:** If a dir has zero source files after a migration, delete it.
4. **.env.example per app:** Each `apps/{app}/` owns its `.env.example`. No root `.env.example`.
5. **.npmrc owns node-linker:** `pnpm-workspace.yaml` declares `packages:` only. `.npmrc` at root owns `node-linker=hoisted`, `strict-peer-dependencies=false`, `auto-install-peers=true`.
6. **tsconfig extends chain:** Every tsconfig in packages/apps extends `@blueprint/config/typescript/*` (base, react, or nextjs).
7. **turbo.json explicit inputs:** Every test task in `turbo.json` declares `inputs` (file globs) for cache correctness.
8. **Package test runners:** Every package with tests has its own vitest config and `test`/`test:watch` scripts.
9. **packages/ui is a loud-fail stub:** Importing `@blueprint/ui` throws with a message pointing to the correct per-platform paths (ADR-0060).
10. **Hooks consolidated:** `apps/web/lib/hooks/` is the canonical location (layered: domain hooks alongside `lib/supabase/`, `lib/auth/`). No `apps/web/hooks/` dir.
11. **Root stays clean (first-impression test):** A Staff Engineer cloning this repo should see only canonical monorepo files at root (`apps/`, `packages/`, `supabase/`, `scripts/`, `docs/`, config files). No ghost build outputs, no legacy single-app artifacts, no orphan config. `.templateignore` must cover all Blueprint-internal files that forkers should not receive.

### What Was Cleaned

| Category | Before | After |
|----------|--------|-------|
| Root ghost `.next/` (4243 files) | Present | Deleted, gitignored |
| Root `.env.local`, `.env.local.bak` | Present | Deleted |
| Root `.env.example` | At root | Moved to `apps/web/` |
| `README.original.md`, `REVIEW.md`, `TASK.md` | At root | Deleted |
| Orphan `apps/web/__tests__/` | 1 file | Merged into `tests/unit/` |
| Duplicate hook tests | In web AND packages/hooks | packages/hooks only |
| Duplicate validator tests | In web AND packages/validators | packages/validators only |
| Utils tests (no runner) | In web, no vitest for packages/utils | In packages/utils with own vitest |
| `nodeLinker` in pnpm-workspace.yaml | Invalid field | Moved to `.npmrc` |
| `apps/web/tsconfig.json` | Standalone | Extends `@blueprint/config/typescript/nextjs` |
| `packages/ui` | Empty stub | Loud-fail stub with error message |
| `apps/web/hooks/` vs `lib/hooks/` | Split | Consolidated into `lib/hooks/` |
| Numeric settings components | 3 unused files | Deleted |
| Marketing component imports | Numeric names in pages | Semantic aliases via index.ts |

## Consequences

- Fork script (`scripts/create-project.sh`) updated to not create `TASK.md`
- `.templateignore` synced with deletions
- `turbo.json` now caches web and utils tests correctly
- Mobile `package.json` has `test:critical`/`test:pr` for turbo compatibility
- Senior devs cloning the repo see a canonical Turborepo + Expo + Supabase structure
