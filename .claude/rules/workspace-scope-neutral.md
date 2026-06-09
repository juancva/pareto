---
description: "Workspace package scope is @repo/* by design (ADR-0127). Never reintroduce @pareto/ or a product-branded scope; never propose renaming @repo/* when forking."
paths:
  - "package.json"
  - "packages/**"
  - "apps/**/package.json"
  - "turbo.json"
  - "tsconfig*.json"
  - ".github/workflows/**"
---

# Workspace Scope Neutral

The workspace package scope is `@repo/*` by design (ADR-0127, cross-ref ADR-0051, ADR-0059).

## Policy

- **NEVER introduce `@pareto/`** in any new file, dependency, or example. It was the old scope; the rename is intentional.
- **NEVER introduce a product-branded scope** (`@cvs/`, `@myapp/`, etc.) in the template itself. Forks inherit `@repo/*` and may rename _after_ forking if they choose.
- **NEVER propose renaming `@repo/*` when helping fork this template.** There is nothing to rename. The neutral scope is the answer to that question.

## Why

Prior to this ADR, the scope was `@pareto/` (template brand). When forking to a product repo, that
brand leaked into the codebase. The fork script attempted a partial rename that left the build in
a broken state (dev-start.sh pointed to a package that no longer existed under the renamed scope).

Scope-neutral `@repo/*` eliminates the decision at fork time: nothing to rename, nothing to break.

## Regression guard

A CI step in `.github/workflows/web-ci.yml` (`Scope regression check`) fails if `@pareto/` reappears
outside the historical docs paths (`docs/decisions`, `docs/archive`, `docs/research`, `docs/qa`, `docs/security`).
