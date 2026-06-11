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

The workspace scope is `@repo/*` by design (ADR-0127). Never introduce `@pareto/` or a product-branded scope. Full rationale: the `project-standards` skill (`monorepo-conventions`).

A CI step in `.github/workflows/web-ci.yml` (`Scope regression check`) fails if `@pareto/` reappears outside historical docs paths.
