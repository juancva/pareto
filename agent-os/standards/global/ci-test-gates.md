# Testing: CI/CD Test Gates

No untested code in production.

## Test Gate Mapping

| Gate | When it runs | What must pass | Blocks |
|------|-------------|----------------|--------|
| **Pre-commit** | Before committing | Lint + TypeScript | Local commit |
| **Pre-merge** | Before merge to `dev` | Lint + TypeScript + Unit + Integration + `/full-review` + `/deslop` | Merge to dev |
| **Staging** | After merge to `dev` | E2E + visual regression | Production deploy |
| **Pre-production** | Before merge to `main` | Full suite + visual regression | Production release |

## Test Priority Scripts

```json
{
  "scripts": {
    "test": "vitest run",
    "test:watch": "vitest",
    "test:critical": "vitest run --grep 'Critical|P0'",
    "test:unit": "vitest run --grep 'unit'",
    "test:integration": "vitest run --grep 'Flow|Integration'",
    "test:e2e": "playwright test",
    "test:e2e:mobile": "playwright test --project=mobile",
    "test:all": "pnpm test && pnpm test:e2e",
    "lint": "eslint .",
    "typecheck": "tsc --noEmit"
  }
}
```

## Flaky Test Policy

| Flaky behavior | Action |
|---------------|--------|
| Fails 1 in 10 runs | Fix the test (timing issue, data dependency) |
| Fails only in CI | Check environment differences (secrets, timezone, resources) |
| Intermittent E2E failure | Add explicit `waitFor`, increase timeouts |
| Can't fix after 2 attempts | Mark with `test.skip` + create ticket to investigate |

- **Retry in CI** -- `retries: 2` in Playwright config, NOT in Vitest (unit tests should never be flaky)
- Track flaky tests -- if skipped for >2 weeks, either fix or delete

## Coverage Targets

| Code area | Target | Enforcement |
|-----------|--------|-------------|
| Business logic (calculations, permissions) | >90% | CI blocks below threshold |
| Hooks (data fetching, mutations) | >80% | CI warns below threshold |
| UI components | >60% | No enforcement (visual testing covers this) |
| Utilities/helpers | >90% | CI blocks below threshold |
| E2E flows | 3-5 critical paths | Must all pass before production |

```ts
// vitest.config.ts
{
  test: {
    coverage: {
      thresholds: {
        lines: 70,
        functions: 70,
        branches: 60,
      }
    }
  }
}
```

## Rules

- **Lint + TypeScript** must pass before commit (pre-commit hook)
- **Unit + Integration** must pass before PR merge (CI gate)
- **E2E** must pass before production deploy (staging gate)
- **Never merge with failing tests** -- fix the test or fix the code, never skip
- **Flaky tests** get 2 attempts to fix, then skip + ticket
- **Coverage targets** are minimums, not goals -- 70% baseline, higher for critical paths
- **Fast feedback** -- unit tests < 30s, integration < 2min, E2E < 10min
- See also: `testing-strategy` for the 3-layer pyramid concept
