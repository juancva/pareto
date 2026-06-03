# ADR-0127: Workspace scope neutral `@repo/*`

**Status:** Accepted  
**Date:** 2026-06-03  
**Cross-ref:** ADR-0051 (Turborepo/pnpm workspaces), ADR-0059 (monorepo structure contract)

---

## Context

The template's internal workspace packages were named with the scope `@pareto/*`
(e.g. `@pareto/hooks`, `@pareto/db`, `@pareto/web`). This is a Turborepo monorepo
convention: the scope is a prefix that ties together the packages in `packages/` and
the apps in `apps/`. It is never published to npm and is invisible to end users.

When forks of this template were created for product projects (e.g. `cvs-retail-events`),
the template brand `@pareto/` leaked into the product codebase. This caused two problems:

1. **Brand leak:** an auditor or new developer opening the repo saw `@pareto/` everywhere,
   creating confusion about ownership.
2. **Broken fork tooling:** `scripts/create-project.sh:219` attempted to rename
   `@pareto/web` → `@<project>/web` in `dev-start.sh` only, leaving every other file
   (`package.json`, `turbo.json`, `tsconfig.*`, code imports) still referencing `@pareto/`.
   The result: `dev-start.sh` pointed to a package that did not exist under the renamed
   scope. This caused Claude to ask the forker ad-hoc how to handle the naming, which
   is the exact kind of ambiguity a template should eliminate.

## Decision

Rename the workspace scope from `@pareto/` to `@repo/*` **once in the template**.

`@repo` is a common convention in Turborepo starters (used by Vercel's official examples).
It is brand-neutral, universally understood in the monorepo ecosystem, and eliminates
the decision at fork time: there is nothing to rename.

The fork script no longer attempts any scope rename. The `@repo/*` scope carries verbatim
into every fork.

## Consequences

- **Positive:** Zero scope-related decisions when forking. The question "should I rename
  `@pareto/*`?" can never arise because `@repo/*` has no brand association.
- **Positive:** The fork script is simpler and safer (one line removed, no partial-rename
  footgun).
- **Positive:** A CI regression guard (`.github/workflows/web-ci.yml`, step
  `Scope regression check`) catches any reintroduction of `@pareto/` in non-historical
  files.
- **Neutral:** Forks that prefer a product-branded scope (e.g. `@cvs/*`) can still do a
  manual find-replace after forking. This is explicitly documented in `FORK-GUIDE.md`.
- **Negative (none):** No behavior or API surface change. The scope is purely internal.

## Alternatives considered

**Rename per-fork (`@<project>/*`):** The original approach. Rejected because it requires
the fork script to reliably find-replace ~260+ files, creates a failure surface on every
fork, and was already broken (partial rename). The "one rename at fork time" cost is real;
the "one rename in the template" cost is a one-time sunk cost.

**Leave `@pareto/*` and document "do not rename":** Simpler, but leaves template brand in
every product repo. An auditor seeing `@pareto/hooks` in a client's codebase is a
friction point. `@repo/*` costs the same to document and avoids the friction.

## Implementation

Grep-based find-replace (token `@pareto/` → `@repo/`) applied in two tiers:
- **Tier 1 (obligatory):** package.json, turbo.json, tsconfig, build configs, CI
  workflows, husky hooks, dev scripts, source code imports (~260 files).
- **Tier 2 (recommended):** living docs, standards, rules, architecture docs (~45 files).
- **Tier 3 (untouched):** historical docs — `docs/decisions/`, `docs/archive/`,
  `docs/research/`, `docs/qa/`, `docs/security/findings-*` — these describe what was
  true at the time and must not be rewritten.
