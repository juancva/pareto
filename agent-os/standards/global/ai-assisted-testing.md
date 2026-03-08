# AI-Assisted Testing

AI generates tests. You review and approve. 3-layer stack for comprehensive coverage.

## 3-layer stack

| Layer | Tool | When to use |
|-------|------|-------------|
| **Code-level** | Vitest + Claude Code | Every feature, every bug fix |
| **Browser** | Playwright MCP | Critical user flows (3-5), visual verification |
| **Autonomous QA** | TestSprite / similar | Post-feature validation, regression at scale (optional) |

## Layer 1: AI-generated test code (daily driver)

Write code → ask AI to generate tests → review with checklist → run → commit.

### Prompt templates

```
# Unit tests
"Write Vitest tests for [function] in [file path].
Cover: happy path, edge cases (empty, null, max values), error cases.
Naming: describe('[Name]') > it('should [action] when [condition]')."

# Flow tests
"Write integration tests for [feature] flow: [step1] → [step2] → [step3].
Use real Supabase test client. Include setup/teardown."

# Regression
"Bug: [description]. Write a test that FAILS with current code.
Include (fix: #[issue]) in test name."
```

### Review checklist (before committing AI tests)

- Tests ASSERT meaningful behavior (not just "doesn't throw")
- Edge cases are realistic (not impossible scenarios)
- Mocks are minimal
- Test names describe behavior, not implementation
- Uses factories (not hardcoded data)
- Tests are independent (no shared state)
- Each test < 5 seconds

## Layer 2: Playwright MCP (browser testing)

| Scenario | Use Playwright MCP? |
|----------|---------------------|
| Verify new UI after building | Yes — build + test in same session |
| Debug visual bugs | Yes — screenshot, analyze, fix |
| Generate E2E test scaffolds | Yes — record flow, refactor |
| Full regression suite | No — use CLI or CI |

## Layer 3: Autonomous QA (optional)

| Scenario | Use autonomous QA? |
|----------|-------------------|
| After AI generates a new feature | Yes — validates AI code quality |
| Regression after refactor | Yes — catches side effects |
| Before production deploy | Yes — full coverage check |
| Simple bug fix (1 file) | No — overkill |

## Decision guide

| Task | Tool |
|------|------|
| Test a pure function | Vitest |
| Test a React hook/component | Vitest + testing-library |
| Test a complete user flow | Playwright |
| Record a flow quickly | Playwright Codegen |
| Verify UI after building | Playwright MCP |
| Full regression after refactor | Autonomous QA |

## When NOT to trust AI tests

| Scenario | Why | Do instead |
|----------|-----|-----------|
| Auth/RLS/permissions | AI may miss attack vectors | Write manually or review line-by-line |
| Financial calculations | Rounding, precision errors | Calculate expected values by hand |
| Complex state machines | AI misses transitions | Draw state diagram first |
| Race conditions | AI can't reason about timing | Write timing tests manually |

## Rules

- **AI generates, human approves** — always review before committing
- **Security/financial tests** — write manually or review with extra scrutiny
- **Start simple, add layers** — Vitest → Playwright → Autonomous QA
- **Vitest is the default** — every project needs it from day 1
- **Playwright for 3-5 critical flows** — not everything needs E2E
- See also: `testing-strategy` for what to test and test pyramid
- See also: `e2e-playwright-patterns` for Page Object Model
- See also: `ci-test-gates` for which tests block deploy
