---
ID: ADR-0059
TITLE: Monorepo Structure Lock Contract
AI_CONTEXT: Load when proposing folder structure changes, adding new packages or apps, or planning features that might affect the workspace topology.
DEPENDENCIES:
  - ./0050-react-native-adoption.md
  - ./0051-monorepo-turborepo.md
  - ./0052-universal-code-sharing.md
---

# 0059. Monorepo Structure Lock Contract

**Date:** 2026-04-08
**Status:** accepted

## Context and Problem Statement

After completing the Turborepo monorepo migration (Phases 1-3 of blueprint-mobile) and Wave 2 (Phases 4+7+8A), we audited the folder structure against industry best practices: create-t3-turbo, Expo official monorepo guide, byCedric's expo-monorepo-example (Expo core team). The audit confirmed Blueprint is at ~85% of the gold standard. The remaining question: which paths are frozen and which can evolve?

## Considered Options

- **Lock current structure with explicit freeze/change contracts** — document what cannot change and what can, preventing future waves from accidentally breaking the monorepo topology
- **Rename packages/config/ to tooling/** — follow the create-t3-turbo pattern of separating dev-time configs from runtime packages
- **Separate repos for web and mobile** — independent repositories with shared code published to npm

## Decision Outcome

**Chosen:** Lock current structure with explicit contracts.

### Frozen Paths (do NOT rename, move, or restructure)

| Path | Why |
|------|-----|
| `apps/web/` | Next.js home; all routes, components, lib |
| `apps/mobile/` | Expo home; src/ layout with Expo Router |
| `packages/{config,db,hooks,types,utils,validators}/` | 6 shared packages consumed by both apps |
| `supabase/` at root | Shared infra (migrations, edge functions, seed) |
| `pnpm-workspace.yaml` pattern: `apps/*` + `packages/*` | Workspace topology |
| Platform resolution: `.web.ts` / `.native.ts` | Cross-platform contract |

### Safe to Change

- Adding new `packages/*` (e.g., `packages/api/`, `packages/ui/`)
- Adding `tooling/*` workspace group (when ESLint/Prettier shared configs are needed)
- Adding new `apps/*` (e.g., `apps/admin/`, `apps/docs/`)
- Files within existing apps/packages (internal refactors)
- New root config files (`.nvmrc`, `.env.example`)

### Consequences

- Future phases (23-31) can add features within existing paths without structural risk
- `packages/config/` stays as-is (rename to `tooling/` rejected: cosmetic risk for zero gain, would break `@blueprint/config/*` imports across all tsconfig.json and app files)
- Separate repos rejected: would require npm publishing or git submodules for shared code, breaking the single-install DX
- Node 22 LTS pinned via `.nvmrc` and `engines` field
