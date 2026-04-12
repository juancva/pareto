# Pareto Testing (P0/P1/P2 Tiers)

Test the 20% that catches 80% of bugs. Prioritize by business impact, not code coverage percentage.

## Priority tiers

### P0: Deploy gate (before every deploy)

Tests that MUST pass before any production deploy. Failure = blocked deploy.

- Auth flow (login, token validation, protected routes)
- Payment flow (checkout, webhook processing, amount validation)
- Core CRUD (the main entity users interact with daily)
- RLS/permission boundaries (user A cannot see user B's data)
- Data integrity (critical calculations, financial amounts)

### P1: PR gate (before every merge)

Tests that must pass before merging feature branches. Failure = blocked PR.

- Business logic (eligibility checks, scoring, state transitions)
- State machines (status changes, lifecycle events)
- API contracts (request/response shape, error codes)
- Webhook handlers (signature verification, idempotency)
- Input validation (Zod schemas, boundary values)

### P2: Periodic (weekly or pre-release)

Tests that run on schedule or before major releases. Failure = investigate, not block.

- Edge cases (empty states, null handling, concurrent access)
- Performance regression (response times, bundle size)
- Visual regression (screenshot comparison)
- Cross-browser (Safari, Firefox quirks)
- Accessibility (WCAG compliance)

## Decision tree

```
Has auth/money/permissions?     -> P0 test (TDD mandatory)
Has business logic/state?       -> P1 test (TDD recommended)
Has conditional branches?       -> P1 test
Pure UI, no logic?              -> P2 or skip
Simple CRUD getter?             -> Skip (framework handles it)
Bug fix?                        -> Regression test at same tier as the bug
New endpoint/function?          -> At least 1 happy + 1 error path
```

## What NOT to test

- Framework behavior (React renders, Supabase client connects)
- Trivial getters (single db.get + return, no conditions)
- Pure delegation (function that only calls another function)
- Static content (hardcoded text, config values)
- Third-party library internals (Stripe SDK, Zod parsing)

## AI detection heuristic

AI agents should auto-classify test priority when writing code:

| Code pattern | Tier | Why |
|---|---|---|
| Money/amounts/prices | P0 | Financial impact |
| `password`, `token`, `session` | P0 | Security |
| RLS policy, `auth.uid()` | P0 | Access control |
| `status`, `state`, `transition` | P1 | State machine |
| `if/else` with 3+ branches | P1 | Business logic |
| Webhook handler | P1 | External contract |
| Zod schema validation | P1 | Input boundary |
| UI component (no logic) | P2 | Visual only |
| Config/constants file | Skip | Static |

## Rules

- P0 tests use TDD (write test before implementation)
- P1 tests: TDD recommended, 80/20 acceptable (implement first, test critical paths)
- P2 tests: implement first, add tests when time permits
- Every bug fix adds a regression test at the tier matching the bug severity
- Coverage percentage is a metric, not a goal. 60% coverage of P0+P1 beats 90% coverage of everything
- See also: `global/testing-strategy.md` (test infrastructure setup)
- See also: `global/ci-test-gates.md` (P0 maps to deploy gate, P1 to PR gate, P2 to post-merge/scheduled)
- Stack extensions: `profiles/next-supabase/`, `profiles/react-vite-supabase/`, `xanoscript/pareto-testing.md`
