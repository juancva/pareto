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

## Layer 2: Browser E2E testing

**Tool hierarchy** (use the simplest that fits):

| Tool | When | Token cost | CI-ready |
|------|------|-----------|----------|
| **Playwright** (primary) | E2E critical flows (3-5), cross-browser | ~13.7K tokens/session | Yes |
| **Vercel agent-browser** | E2E when context budget matters | ~93% less than Playwright | Yes |
| **TestSprite** | Autonomous QA at scale (optional) | Varies | Yes |

| Scenario | Tool |
|----------|------|
| Verify new UI after building | Playwright MCP or Vercel agent-browser |
| Debug visual bugs | Chrome DevTools MCP (`take_screenshot`) — NOT Playwright |
| Generate E2E test scaffolds | Playwright Codegen |
| Full regression suite | Playwright CLI or CI |
| Post-feature autonomous QA | TestSprite |

**Chrome DevTools MCP is NOT Layer 2.** It's a debugging tool (Step 6), not a testing tool (Step 5). See `browser-debugging` standard.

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
